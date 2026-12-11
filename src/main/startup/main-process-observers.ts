import { powerMonitor } from 'electron'
import type { Store } from '../persistence/loading-store/store'
import { AgentAwakeService } from '../power/agent-awake-service'
import { bindAgentAwakeToHookStatus } from '../power/agent-awake-hook-status-binding'
import { normalizeComputerAwakeMode } from '../../shared/app-lifecycle/computer-awake-mode'
import { registerSystemResumeBroadcast } from '../power/system-resume-broadcast'
import { recordWakeSignal } from '../power/wake-signal-clock'
import { installBackgroundRunAwakeHold } from '../power/background-run-awake-hold'
import { holdPowerSaveBlocker } from '../power/power-save-blocker-hold'
import { isKeepAwakeBlockedByTeam } from '../power/keep-awake-team-policy'
import { ORCA_CLOUD_TEAM_POLICY_FLAGS } from '../../shared/orca-profiles/orca-cloud-team-policy'
import { onTeamFeatureBlockChanged } from '../orca-profiles/cloud-auth/active-team-capabilities'
import { readDesktopAwayState } from '../notifications/desktop-away-state'
import {
  listCapableSharedControlSockets,
  startDesktopPresenceReporter
} from '../notifications/desktop-presence-reporter'
import { agentHookServer } from '../agent-hooks/server/agent-hook-server'
import { initTelemetry, track } from '../telemetry/client'
import { trackRustNativeDaemonLaunch } from '../telemetry/rust-native-daemon-telemetry'
import {
  getLastRustPtyHostLaunchStatus,
  setRustPtyHostLaunchObserver,
  type RustPtyHostLaunchStatus
} from '../pty/rust-pty-host/pty-backend'
import { mainProcessState as state } from './main-process-state'
import { runAfterFirstWindowShown } from './main-window/first-window-deferral'
import { isEnterpriseFeatureEnabled } from '../../shared/enterprise'

const TELEMETRY_CLIENT_START_FALLBACK_MS = 15_000

function feedWakeSignalClock(): () => void {
  const onResume = (): void => recordWakeSignal('resume')
  const onUnlock = (): void => recordWakeSignal('unlock-screen')
  const onUserActive = (): void => recordWakeSignal('user-did-become-active')
  powerMonitor.on('resume', onResume)
  powerMonitor.on('unlock-screen', onUnlock)
  powerMonitor.on('user-did-become-active', onUserActive)
  return () => {
    powerMonitor.off('resume', onResume)
    powerMonitor.off('unlock-screen', onUnlock)
    powerMonitor.off('user-did-become-active', onUserActive)
  }
}

/** Main's power, presence, awake and telemetry observers; core observers start in composition. */
export function initializeMainProcessObservers(store: Store): void {
  state.unsubscribeSystemResumeBroadcast = registerSystemResumeBroadcast()
  if (process.platform === 'darwin') {
    state.unsubscribeWakeSignalClock = feedWakeSignalClock()
  }
  // Bots' Tidy-up and Look around hold off idle sleep while they run; display sleep is fine.
  installBackgroundRunAwakeHold(() =>
    isKeepAwakeBlockedByTeam() ? () => {} : holdPowerSaveBlocker('prevent-app-suspension')
  )
  state.stopDesktopPresenceReporter = startDesktopPresenceReporter({
    readAway: () => readDesktopAwayState(powerMonitor),
    listTargets: listCapableSharedControlSockets,
    subscribePowerEvents: ({ away, back }) => {
      powerMonitor.on('suspend', away)
      powerMonitor.on('lock-screen', away)
      powerMonitor.on('resume', back)
      powerMonitor.on('unlock-screen', back)
      return () => {
        powerMonitor.off('suspend', away)
        powerMonitor.off('lock-screen', away)
        powerMonitor.off('resume', back)
        powerMonitor.off('unlock-screen', back)
      }
    }
  })
  if (process.platform === 'linux') {
    // Chromium 156 lazily sends ext_idle_notifier_v1.get_idle_notification(5000) without calling
    // connection_->Flush(); warming up before window creation lets first-window Wayland traffic flush it.
    try {
      powerMonitor.getSystemIdleTime()
    } catch {
      // Best-effort warmup must never fail startup.
    }
  }
  state.agentAwakeService = new AgentAwakeService()
  state.agentAwakeService.setBlockedByTeam(isKeepAwakeBlockedByTeam())
  state.agentAwakeService.setMode(
    normalizeComputerAwakeMode(
      store.getSettings().computerAwakeMode,
      store.getSettings().keepComputerAwakeWhileAgentsRun
    )
  )
  // Hydrated rows preserve UI only; only this runtime's live hook events may keep the machine awake.
  state.agentAwakeService.setStatuses([])
  const unsubscribeHookStatus = bindAgentAwakeToHookStatus(agentHookServer, state.agentAwakeService)
  const unsubscribeKeepAwakePolicy = onTeamFeatureBlockChanged(
    ORCA_CLOUD_TEAM_POLICY_FLAGS.keepAwake,
    (blocked) => state.agentAwakeService?.setBlockedByTeam(blocked)
  )
  state.unsubscribeAgentAwakeStatusChanges = () => {
    unsubscribeHookStatus()
    unsubscribeKeepAwakePolicy()
  }
  if (isEnterpriseFeatureEnabled('telemetry')) {
    // Initialize before IPC/renderers can track; the telemetry client gates dev/disabled cases itself.
    // Load the SDK after first paint (#35752); headless serve and GPU failures never show a window.
    initTelemetry(store, (start) =>
      runAfterFirstWindowShown(start, TELEMETRY_CLIENT_START_FALLBACK_MS)
    )
    // Inject tracking because plain-Node daemon/CLI imports of pty-backend cannot load Electron telemetry.
    const reportMainRustPtyHostLaunch = (status: RustPtyHostLaunchStatus): void => {
      trackRustNativeDaemonLaunch({
        daemon: 'terminal_host',
        outcome: status.outcome,
        reason: status.reason
      })
    }
    setRustPtyHostLaunchObserver(reportMainRustPtyHostLaunch)
    const existingRustPtyHostLaunch = getLastRustPtyHostLaunchStatus()
    if (existingRustPtyHostLaunch) {
      reportMainRustPtyHostLaunch(existingRustPtyHostLaunch)
    }
    const profileStateStartup = state.profileStateStartup
    if (profileStateStartup) {
      track('profile_state_authority_selected', {
        backend: profileStateStartup.backend,
        classification: profileStateStartup.classification,
        authority_mode: 'sqlite-established',
        runtime: profileStateStartup.runtime,
        migrated: profileStateStartup.migrated
      })
    }
  }
}
