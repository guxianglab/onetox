import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { OrcaRuntimeRpcServer } from '../runtime/rpc/server/runtime-rpc'
import type { AutomationService } from '../automations/automation-service'
import type { PluginService } from '../plugins/plugin-service'
import type { PluginAutoUpdater } from '../plugins/catalog/plugin-auto-updater'
import type { PluginUpdateReviewNotices } from '../plugins/catalog/plugin-update-review-notices'
import type { PluginMarketplaceService } from '../plugins/catalog/plugin-marketplace-service'
import type { PluginMarketplaceInstaller } from '../plugins/catalog/plugin-marketplace-installer'
import type { KeybindingService } from '../keybindings/keybinding-service'
import type { Store } from '../persistence/loading-store/store'
import type { RendererShutdownCheckpointService } from './renderer-shutdown-checkpoint-service'
import { ServeReadinessPublisher } from '../server/serve-readiness'
import { beginProfileShutdownCheckpoint } from '../persistence/profile-shutdown-checkpoint'

/** The desktop application core's services; composition fills the slots, shutdown retires them. */
export class DesktopCore {
  stopTeamPolicyRefresh: (() => void) | null = null
  runtime: OrcaRuntimeService | null = null
  runtimeRpc: OrcaRuntimeRpcServer | null = null
  installRemoteManagedAgentHooks?: () => void
  readonly serveReadinessPublisher = new ServeReadinessPublisher()
  uninstallRepoMaintenanceIdleGate: (() => Promise<void>) | null = null
  uninstallHookStatusRepublish: (() => void) | null = null
  repoMaintenanceShutdown: Promise<void> = Promise.resolve()
  watcherShutdownDone = false
  automations: AutomationService | null = null
  pluginService: PluginService | null = null
  stopTeamPluginPolicy: (() => void) | null = null
  pluginMarketplaceService: PluginMarketplaceService | null = null
  pluginMarketplaceInstaller: PluginMarketplaceInstaller | null = null
  ensurePluginMarketplaceServices:
    | (() => Promise<{
        marketplace: PluginMarketplaceService
        installer: PluginMarketplaceInstaller
      }>)
    | null = null
  pluginAutoUpdater: Pick<PluginAutoUpdater, 'getState' | 'dispose'> | null = null
  pluginUpdateReviewNotices: Pick<PluginUpdateReviewNotices, 'take'> | null = null
  keybindings: KeybindingService | null = null
  skillTransactionRecovery: Promise<unknown> = Promise.resolve()
  rendererCheckpoint: RendererShutdownCheckpointService | null = null

  private profileCheckpoint: Promise<void> | null = null

  /** One final-profile checkpoint per process, shared by quit and startup-failure cleanup. */
  checkpointProfile(
    store: Pick<Store, 'flushPendingOrThrowAsync'> | null,
    paneGridFlush: () => Promise<void> | null | undefined
  ): Promise<void> {
    this.profileCheckpoint ??= beginProfileShutdownCheckpoint(store, paneGridFlush())
    return this.profileCheckpoint
  }
}
