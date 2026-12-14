import { getAppEnvironment } from '../../../../shared/app-lifecycle/app-environment'
import type { OrcaRuntimeService } from '../../../runtime/orca-runtime'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { isAgentStatusHooksEnabled } from '../../../../shared/agent-hook-listener/configuration/agent-status-hooks-setting'
import { findWindowsPwshAsync } from '../../../providers/shell-launch/windows/powershell-launch-async'
import { LocalPtyProvider } from '../../../providers/local-pty/local-pty-provider'
import type { LocalPtyProviderOptions } from '../../../providers/local-pty/local-pty-provider-types'
import { buildPtyHostEnv } from '../host-env/assembly'
import { detectBareShellPluginAgentsOnPath } from '../../../agent-hooks/installation/bare-shell-plugin-agent-presence'
import { stampRuntimeSourceEnv } from '../../../../shared/remote-runtime/host-catalog/runtime-source-env'
import { getRuntimeSourceStamp } from '../../../runtime/hosts/platform-probe/host-descriptor'
import type { GetSelectedCodexHomePath } from '../host-env/types'
import { isCurrentPtyExit, ptyOwnership } from './ownership-state'
import { localProvider } from './registry'
import { clearProviderPtyState } from './state-cleanup'
import { visibleRendererPtys } from '../delivery/visibility-state'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../shared/workspace-layout/layout-owner-switch'

export function configureLocalPtyProvider(args: {
  runtime?: OrcaRuntimeService
  getSettings?: () => GlobalSettings
  getSelectedCodexHomePath?: GetSelectedCodexHomePath
  trustedTerminalHandleEnv: Set<string>
  invalidateHiddenRendererPtyTail?: (id: string) => void
}): void {
  // Daemon providers assemble their own environment; configure only the in-process provider.
  if (!(localProvider instanceof LocalPtyProvider)) {
    return
  }
  const { runtime, getSettings, trustedTerminalHandleEnv } = args
  const buildLocalSpawnEnv: NonNullable<LocalPtyProviderOptions['buildSpawnEnv']> = async (
    id,
    baseEnv,
    ctx
  ) => {
    const ptySettings = getSettings?.()
    const agentStatusHooksEnabled = isAgentStatusHooksEnabled(ptySettings)
    const agentsOnPath = agentStatusHooksEnabled
      ? await detectBareShellPluginAgentsOnPath(ptySettings)
      : undefined
    const env = buildPtyHostEnv(id, baseEnv, {
      isPackaged: getAppEnvironment().isPackaged(),
      resourcesPath: process.resourcesPath,
      userDataPath: getAppEnvironment().getPath('userData'),
      launchCommand: ctx?.command,
      launchAgent: ctx?.launchAgent,
      shellPath: ctx?.shellPath,
      agentStatusHooksEnabled,
      agentsOnPath,
      disabledTuiAgents: ptySettings?.disabledTuiAgents,
      networkProxySettings: ptySettings,
      routeBrowserOpensToClient: runtime?.shouldRelayTerminalBrowserOpens?.()
    })
    // Supply terminal identity at process start so agents can address orchestration without another RPC.
    const requestedHandle = baseEnv.ORCA_TERMINAL_HANDLE
    const preAllocatedHandle =
      requestedHandle && trustedTerminalHandleEnv.has(requestedHandle)
        ? requestedHandle
        : runtime?.preAllocateHandleForPty(id)
    if (requestedHandle && requestedHandle !== preAllocatedHandle) {
      delete env.ORCA_TERMINAL_HANDLE
    }
    if (preAllocatedHandle) {
      env.ORCA_TERMINAL_HANDLE = preAllocatedHandle
    }
    stampRuntimeSourceEnv(
      env,
      getRuntimeSourceStamp(runtime, getAppEnvironment().getPath('userData'))
    )
    return env
  }
  localProvider.configure({
    isHistoryEnabled: () => getSettings?.()?.terminalScopeHistoryByWorktree ?? true,
    getWindowsShell: () => getSettings?.()?.terminalWindowsShell,
    getDefaultShell: () => getSettings?.()?.terminalDefaultShell,
    getWindowsPowerShellImplementation: () =>
      getSettings ? (getSettings()?.terminalWindowsPowerShellImplementation ?? 'auto') : undefined,
    findPwsh: () => findWindowsPwshAsync(),
    buildSpawnEnv: buildLocalSpawnEnv,
    onSpawned: (id, incarnationId) => runtime?.onPtySpawned(id, incarnationId),
    onExit: (id, code, incarnationId, cause) => {
      if (!isCurrentPtyExit({ id, incarnationId })) {
        return
      }
      const viewShown = ORCA_LAYOUT_OWNER_IS_MAIN && visibleRendererPtys.has(id)
      // Flush any withheld hidden-drop marker before teardown wipes drop memory so kept panes still restore final output.
      args.invalidateHiddenRendererPtyTail?.(id)
      clearProviderPtyState(id, { exitProven: true })
      ptyOwnership.delete(id)
      runtime?.onPtyExit(id, code, incarnationId, {
        providerExitObserved: true,
        ...(viewShown ? { viewShown: viewShown } : {}),
        ...(cause ? { cause } : {})
      })
    },
    onData: (id, data, timestamp, sequenceChars, transformed) =>
      runtime?.onPtyData(id, data, timestamp, sequenceChars ?? data.length, transformed)
  })
}
