import type { DesktopCore } from './desktop-core'
import type { DesktopCoreProfile } from './desktop-core-startup-failure'
import type { NamedQuitTeardown } from '../startup/quit/quit-teardown-deadline'
import { settleWithinMs } from '../startup/quit/quit-teardown-deadline'
import { markHostShuttingDown } from '../startup/quit/host-shutdown-state'
import { killAllPty } from '../ipc/pty/provider/kill-all'
import * as daemon from '../daemon/providers/lifecycle/daemon-provider-state'
import { agentHookServer } from '../agent-hooks/server/agent-hook-server'
import { botToolRelay } from '../bots/tool-relay/bot-tool-relay'
import { stopStructuredAgentSessionRuntime } from '../runtime/agent-session/installation/structured-agent-session-runtime'
import { setStructuredAgentSessionTeardownTrigger } from '../runtime/agent-session/installation/structured-agent-session-runtime-teardown'
import {
  beginProviderRelayQuit,
  providerRelayDetachesSettled
} from '../provider-relay/app-provider-relays'
import { awaitRuntimeFileWatcherUnsubscribes } from '../runtime/files/watch/file-watcher-leases'
import { clearRuntimeMetadataIfOwned } from '../runtime/rpc/server/runtime-metadata'
import { worktreeRemovalLifetime } from '../workspaces/removal/worktree-removal-lifetime'
import { getCanonicalUserDataPath } from '../persistence/loading-store/user-data-path'
import { getWorkspaceCleanupRunner } from '../workspaces/cleanup/workspace-cleanup-runner-registry'
import { shutdownWatchersOnce } from '../startup/quit/filesystem-watcher-quit-shutdown'

// Allow pack-refs time to terminate and unlink its lock.
const REF_MAINTENANCE_QUIT_DEADLINE_MS = 2_000

/** Native steps that sit between core steps today; each runs synchronously at its point. */
export type DesktopCoreShutdownNative = {
  /** Before schedulers, plugins and sessions stop: native observers, diagnostics and tray. */
  afterPushStopped(): void
  /** Before emulator stop and the final save: browser guests, cookies and routes. */
  retireBrowsers(): NamedQuitTeardown[]
  retireBrowserClientHosts(): NamedQuitTeardown[]
  /** Dev-parent death leaves its temporary profile ownerless, so the daemon is shut down instead. */
  isDevParentShutdown(): boolean
}

function stopPluginsAndSessions(
  core: DesktopCore,
  trigger: 'update' | 'quit'
): {
  pluginHostShutdown: Promise<void>
  structuredAgentSessionShutdown: Promise<unknown>
} {
  core.automations?.stop()
  core.stopTeamPolicyRefresh?.()
  core.stopTeamPolicyRefresh = null
  core.stopTeamPluginPolicy?.()
  core.stopTeamPluginPolicy = null
  if (core.runtime) {
    getWorkspaceCleanupRunner(core.runtime)?.stop()
  }
  // Plugin hosts are forked children; dispose escalates to SIGKILL, and the teardown join keeps Electron from exiting first and orphaning them.
  core.pluginKillListService?.dispose()
  core.pluginKillListService = null
  core.pluginMarketplaceService = null
  core.pluginMarketplaceInstaller = null
  core.ensurePluginMarketplaceServices = null
  core.pluginAutoUpdater?.dispose()
  core.pluginAutoUpdater = null
  core.pluginUpdateReviewNotices = null
  const pluginHostShutdown = core.pluginService?.dispose() ?? Promise.resolve()
  // Stamp resume reasons before stopping sessions; an update restart was not a user quit.
  setStructuredAgentSessionTeardownTrigger(trigger)
  beginProviderRelayQuit()
  const structuredAgentSessionShutdown = stopStructuredAgentSessionRuntime()
  core.pluginService = null
  return { pluginHostShutdown, structuredAgentSessionShutdown }
}

/**
 * Will-quit: starts every core teardown in today's order and returns its named joins.
 * Final saves wait only for pane grids, paint ledger, removals and the checkpoint; SSH leases are
 * marked detached immediately before the final flush starts, with no await between them.
 */
export function beginDesktopCoreShutdown(
  core: DesktopCore,
  profile: DesktopCoreProfile,
  trigger: 'update' | 'quit',
  native: DesktopCoreShutdownNative
): NamedQuitTeardown[] {
  const runtime = core.runtime
  // Include pane grids still inside their write burst in final save.
  const paneGridFlush = runtime?.flushPaneGrids() ?? null
  // Before the daemon detaches: the next run reads quiet agents' retained frames from it.
  const paintLedgerSave = runtime?.saveReattachedPaintLedger() ?? null
  // A renderer can veto before-quit; push must survive until quit is committed.
  markHostShuttingDown()
  runtime?.stopRestoredMailRedrive()
  const profileCheckpoint = core.checkpointProfile(profile.store, () => paneGridFlush)
  const removalShutdown = worktreeRemovalLifetime.close()
  const removalQuiescence = removalShutdown.then(
    () => true,
    (error) => {
      console.error('[worktrees] Failed to finish stopping workspace deletion:', error)
      return false
    }
  )
  core.desktopPushService?.stop()
  native.afterPushStopped()
  const { pluginHostShutdown, structuredAgentSessionShutdown } =
    stopPluginsAndSessions(core, trigger)
  // Wait briefly for ref maintenance instead of killing mid-prune and stranding its lock; an orphan can finish safely.
  const refMaintenanceShutdown = settleWithinMs(
    Promise.all([core.repoMaintenanceShutdown, core.uninstallRepoMaintenanceIdleGate?.()]).then(
      () => {}
    ),
    REF_MAINTENANCE_QUIT_DEADLINE_MS
  ).then(() => {})
  core.uninstallRepoMaintenanceIdleGate = null
  // Chat teardown reads background work afterward; clearing status loses subagent/command-only resume offers.
  agentHookServer.stop({ keepStatus: true })
  botToolRelay.close()
  const botMemoryHistoryFlush = runtime?.bots.memory.historySettled() ?? Promise.resolve()
  const browserJoins = native.retireBrowsers()
  const finalStore = profile.store
  const beginFinalSave = (removalStopped: boolean) => {
    killAllPty()
    const watcherShutdown = shutdownWatchersOnce()
    const storeFlush = (async () => {
      if (!finalStore) {
        return
      }
      try {
        await finalStore.flushFinalOrThrowAsync()
        await finalStore.freezeWritesAsync()
        if (removalStopped) {
          profile.releaseAdmission()
        }
      } catch (error) {
        console.error('[persistence] Failed to finalize profile state:', error)
      }
    })()
    return { watcherShutdown, storeFlush }
  }
  // Removal writers and pending pane grids must settle before the profile freezes.
  const finalSaves = Promise.all([
    paneGridFlush,
    paintLedgerSave,
    removalQuiescence,
    profileCheckpoint.catch(() => {})
  ]).then(([, , stopped]) => beginFinalSave(stopped))
  const storeFlush = finalSaves.then((saves) => saves.storeFlush)
  const watcherShutdown = finalSaves.then((saves) => saves.watcherShutdown)
  const browserClientHostJoins = native.retireBrowserClientHosts()
  const skillUploadShutdown = runtime?.disposeSkillUploadSessions() ?? Promise.resolve()
  // Capture ownership before awaits let other teardown paths clear runtime state.
  const ownedPid = process.pid
  const ownedRuntimeId = runtime?.getRuntimeId()
  const rpcStopAndClear = core.runtimeRpc
    ? core.runtimeRpc
        .stop()
        .then(() => awaitRuntimeFileWatcherUnsubscribes())
        .then(() => {
          if (ownedRuntimeId) {
            // Match the runtime writer's canonical metadata path, not late app.getPath.
            clearRuntimeMetadataIfOwned(getCanonicalUserDataPath(), ownedPid, ownedRuntimeId)
          }
        })
        .catch((error) => console.error('[runtime] Failed to stop local RPC transport:', error))
    : Promise.resolve()
  // After session and RPC teardown, which can still retire notifications; will-quit is past every veto.
  const notificationDismissalClose = Promise.allSettled([
    structuredAgentSessionShutdown,
    rpcStopAndClear
  ]).then(() => runtime?.closeNotificationDismissals())
  // Normal quits preserve the detached daemon for warm reattach.
  // Chat agents handed to the daemon need their detach to arrive before the client goes.
  const daemonTeardown = Promise.all([
    removalQuiescence,
    providerRelayDetachesSettled(structuredAgentSessionShutdown)
  ]).then(() =>
    native.isDevParentShutdown() ? daemon.shutdownDaemon() : daemon.disconnectDaemon()
  )
  return [
    { name: 'worktree-removals', promise: removalShutdown },
    { name: 'state-checkpoint', promise: profileCheckpoint },
    { name: 'daemon', promise: daemonTeardown },
    ...browserJoins,
    { name: 'runtime-rpc', promise: rpcStopAndClear },
    { name: 'watchers', promise: watcherShutdown },
    ...browserClientHostJoins,
    { name: 'plugin-hosts', promise: pluginHostShutdown },
    { name: 'skill-uploads', promise: skillUploadShutdown },
    { name: 'ref-maintenance', promise: refMaintenanceShutdown },
    { name: 'structured-agent-session', promise: structuredAgentSessionShutdown },
    { name: 'notification-dismissals', promise: notificationDismissalClose },
    { name: 'bot-memory-history', promise: botMemoryHistoryFlush },
    { name: 'state', promise: storeFlush }
  ]
}
