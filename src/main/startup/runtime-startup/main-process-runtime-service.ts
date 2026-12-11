import { configureDesktopCloudServices } from '../../runtime/construction/desktop-workspace-services'
import {
  setAfterRuntimeEnvironmentRemoval,
  setBeforeRuntimeEnvironmentRemoval
} from '../../ipc/runtime-environments/catalog/runtime-environment-removal-hooks'
import { getCanonicalUserDataPath } from '../../persistence/loading-store/user-data-path'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { clearProviderPtyState } from '../../ipc/pty/provider/state-cleanup'
import { agentHookServer } from '../../agent-hooks/server/agent-hook-server'
import { toAgentStatusIpcPayload } from '../../agent-hooks/server/server-status-identity'
import { loadAgentSessionClaimSigner } from '../../runtime/agent-session/ownership/agent-session-claim-identity'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'
import type { Store } from '../../persistence/loading-store/store'
import type { DesktopCore } from '../../core-desktop/desktop-core'
import { getDaemonProvider } from '../../daemon/providers/lifecycle/daemon-provider-state'
import { createOrchestrationEnvironmentTransport } from '../../ipc/runtime-environments/requests/orchestration-environment-transport'
import { trackRuntimeEnvironmentVerifiedTransitions } from '../../ipc/runtime-environments/status/runtime-environment-verified-transitions'
import { onRuntimeEnvironmentStatusPublished } from '../../ipc/runtime-environments/status/runtime-environment-status-owner'
import { recordObservedAgentStatusPaneIdentity } from '../../runtime/terminal/identity/agent-status-observed-pane-identity'
import { bindTerminalPaneStatusLifecycle } from '../../ipc/pty/pane/terminal-pane-status-lifecycle'
import { startAgentStateRulesLiveUpdates } from '../../runtime/agent-state-rules/agent-state-rules-live-update'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../shared/workspace-layout/layout-owner-switch'
import { installLegacyJournalRetirementReporting } from '../../native-chat/agent-session-journal/journal-legacy-retirement-reporting'
import { providePairedDesktopComputerName } from '../../ipc/runtime-environments/connections/paired-desktop-account-declaration'
import type { RuntimeDesktopHostPorts } from '../../backend/runtime-desktop-host-ports'
import {
  attachSharedRuntimeHostPorts,
  bindSharedRuntimeAgentHooks,
  configureSharedBotShareClient,
  createSharedOrcaRuntime
} from '../../backend/shared-runtime-construction'

export type DesktopRuntimeServiceDeps = {
  store: Store
  userDataPath: string
  isPackaged: boolean
  servedOrcaProfileId: string | undefined
  desktopHost: RuntimeDesktopHostPorts
  registerCleanup: (cleanup: () => void) => void
}

export function initializeMainProcessRuntime(
  core: DesktopCore,
  deps: DesktopRuntimeServiceDeps
): OrcaRuntimeService {
  const { store } = deps
  // Desktop and headless serve alike: whichever runs the profile's cleanup reports through here.
  installLegacyJournalRetirementReporting()
  // Process-scope subscription covers desktop, headless serve and fleet status.
  const { runtime, observedPaneIdentities } = createSharedOrcaRuntime({
    store,
    agentSessionClaimSigner: loadAgentSessionClaimSigner(
      getProfileUserDataPath(),
      getProfileUserDataPath()
    ),
    agentHookServer,
    attestAgentHookCompatibilityAuthority: true,
    servedOrcaProfileId: deps.servedOrcaProfileId,
    skillTransactionRecovery: core.skillTransactionRecovery,
    desktopHost: deps.desktopHost,
    ptyHost: {
      onPtyStopped: clearProviderPtyState,
      canRecoverPersistentLocalPtys: () => getDaemonProvider() !== null
    },
    pairedEnvironments: {
      // Resolve per call: the RPC server/device registry is constructed later with this runtime.
      getPairedDeviceName: (pairedDeviceId) =>
        core.runtimeRpc?.pairedDeviceName(pairedDeviceId) ?? null,
      getPairedDeviceAccount: (pairedDeviceId, connectionClaim) =>
        core.runtimeRpc?.pairedDeviceTypist(pairedDeviceId, connectionClaim) ?? null,
      orchestrationEnvironmentTransport: {
        ...createOrchestrationEnvironmentTransport(),
        onEnvironmentVerified: (listener) =>
          onRuntimeEnvironmentStatusPublished(trackRuntimeEnvironmentVerifiedTransitions(listener))
      }
    }
  })
  // Desktop and headless hosts each evaluate their own panes' rules.
  startAgentStateRulesLiveUpdates(store, () => {})
  bindTerminalPaneStatusLifecycle(runtime, store)
  core.runtime = runtime
  providePairedDesktopComputerName(() => runtime.readMachineName())
  runtime.attachAgentStatusStore(agentHookServer)
  agentHookServer.subscribeEnrichedStatus((enriched) =>
    recordObservedAgentStatusPaneIdentity(observedPaneIdentities, enriched, runtime)
  )
  bindSharedRuntimeAgentHooks(runtime, agentHookServer, observedPaneIdentities)
  // Main records pane resume state from accepted status.
  if (ORCA_LAYOUT_OWNER_IS_MAIN) {
    agentHookServer.subscribeEnrichedStatus((enriched) =>
      runtime.recordHookStatusResume(toAgentStatusIpcPayload(enriched))
    )
    agentHookServer.subscribePaneStatusClear((clear) => runtime.forgetHookStatusResume(clear))
    agentHookServer.subscribeStatusDrop((paneKey) => runtime.forgetHookStatusResume({ paneKey }))
  }
  attachSharedRuntimeHostPorts(runtime, {
    desktopHost: deps.desktopHost,
    followSystemAppearance: ORCA_LAYOUT_OWNER_IS_MAIN
  })
  runtime.startupWorkerAuthority.begin()
  const pairedServerAskRemoval = () =>
    import('../../runtime/orchestration/federation/paired-server-asks/paired-server-ask-removal')
  // Best effort while the credential still exists: what is owed goes back and the server hears it.
  setBeforeRuntimeEnvironmentRemoval(async (environmentId) =>
    (await pairedServerAskRemoval()).settlePairedServerAsksOnRemoval(runtime, environmentId)
  )
  setAfterRuntimeEnvironmentRemoval(async (environmentId) =>
    (await pairedServerAskRemoval()).settleRemovedPairedServerAsks(runtime, environmentId)
  )
  return runtime
}

export function configureRuntimeServices(
  _core: DesktopCore,
  runtime: OrcaRuntimeService,
  {
    store,
    userDataPath,
    isPackaged
  }: Pick<DesktopRuntimeServiceDeps, 'store' | 'userDataPath' | 'isPackaged'>
): void {
  configureDesktopCloudServices(runtime, () => store.getSettings(), userDataPath)
  configureSharedBotShareClient(runtime, { userDataPath, isPackaged })
  runtime.setCommitMessageAgentEnvironmentResolvers({
    resolveBaseEnvironment: async () => {
      const { resolveHostAgentBaseEnvironment } =
        await import('../../runtime/agent-session/environment/structured-agent-shell-environment')
      return resolveHostAgentBaseEnvironment(store.getSettings())
    }
  })
}
