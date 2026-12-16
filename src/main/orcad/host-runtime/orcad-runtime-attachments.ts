import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { BackendServiceCleanup } from '../../backend/service-composition'
import type { Store } from '../../persistence/loading-store/store'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../shared/workspace-layout/layout-owner-switch'
import { installHostDaemonProviderRelayRoute } from '../../provider-relay/host-daemon-provider-relay-route'
import { admitOrcadProviderRelaySpawn } from '../host-lifecycle/managed-stop/orcad-stop-terminal-admission'

/** Before the chat journal opens, so chats kept by the daemon across an orcad restart reattach. */
export function installOrcadDaemonProviderRelayRoute(
  daemonStartup: Promise<unknown>,
  store: Pick<Store, 'getSettings' | 'getBots'>
): boolean {
  return installHostDaemonProviderRelayRoute({
    daemonReady: () => daemonStartup,
    appVersion: getAppEnvironment().getVersion(),
    settings: () => store.getSettings(),
    bots: () => store.getBots(),
    admitSpawn: admitOrcadProviderRelaySpawn
  })
}

/** Wires store-backed runtime services that orcad owns once the runtime is constructed. */
export async function attachOrcadRuntimeServices(args: {
  runtime: OrcaRuntimeService
  store: Store
  registerCleanup: (cleanup: BackendServiceCleanup) => void
}): Promise<void> {
  const { runtime, store, registerCleanup } = args
  // Agent detection answers RPC before release reclaim, and must count OneTox's copies then too.
  const { provideManagedAgentDetection } =
    await import('../../runtime/rpc/methods/host-management/managed-copy-detection')
  provideManagedAgentDetection()

  const { installFirstWorkRenameHookSubscription } =
    await import('../../agent-hooks/first-work/first-work-rename-hook-subscription')
  const { firstWorkRenameDeps } =
    await import('../../agent-hooks/first-work/first-work-rename-runtime')
  registerCleanup(installFirstWorkRenameHookSubscription(firstWorkRenameDeps(store, runtime)))
  const { installAgentTurnWorktreeActivity } =
    await import('../../agent-hooks/runtime/agent-turn-worktree-activity')
  registerCleanup(installAgentTurnWorktreeActivity())

  const { configureSharedBotShareClient } =
    await import('../../backend/shared-runtime-construction')
  const appEnv = getAppEnvironment()
  configureSharedBotShareClient(runtime, {
    userDataPath: appEnv.getPath('userData'),
    isPackaged: appEnv.isPackaged()
  })
}

export async function repairOrcadDuplicatePtyPanes(
  store: Store,
  runtime: OrcaRuntimeService
): Promise<void> {
  if (!ORCA_LAYOUT_OWNER_IS_MAIN) {
    return
  }
  const { repairDuplicatePtyPanesOnStart } =
    await import('../../runtime/terminal/identity/moved-pane-owner-rekey')
  // Wait behind earlier writes and persist repair before reconciliation/RPC admission.
  await repairDuplicatePtyPanesOnStart(store, runtime)
}

/** First RPC clients must see a fully published graph. */
export async function publishOrcadRuntimeGraph(runtime: OrcaRuntimeService): Promise<void> {
  const { publishHeadlessRuntimeGraph } =
    await import('../../runtime/session-graph/headless-runtime-graph')
  publishHeadlessRuntimeGraph(runtime)
  // Only the runtime can identify running shells and install deferred migrated history.
  void runtime.installPendingOrcadMigrationShellHistory().catch((error: unknown) => {
    console.error('[orcad-migration] installing pending shell history failed:', error)
  })
}

export async function startOrcadManagedRuntimeReleases(runtime: OrcaRuntimeService): Promise<void> {
  const { reclaimManagedRuntimeReleasesAtLaunch, startManagedRuntimeAutoUpdates } =
    await import('../../runtime/rpc/methods/host-management/managed-runtime-install')
  reclaimManagedRuntimeReleasesAtLaunch(runtime)
  startManagedRuntimeAutoUpdates()
}

export function registerOrcadRuntimeShutdownSteps(
  runtime: OrcaRuntimeService,
  registerCleanup: (cleanup: BackendServiceCleanup) => void,
  stopLarkHost?: () => void
): void {
  // Run after RPC stops; later dismissal records save synchronously until exit.
  registerCleanup(() => runtime.closeNotificationDismissals())
  // Stop recovery retries before final profile flush.
  registerCleanup(() => runtime.stopRestoredMailRedrive())
  registerCleanup(() => runtime.stopLegacyWorkerTerminalRecovery())
  // The shared runtime installed the Feishu/Lark host: its stop unwatches the connector switch,
  // clears the RPC-visible host and stops listeners and connections before the profile flush.
  registerCleanup(() => stopLarkHost?.())
}
