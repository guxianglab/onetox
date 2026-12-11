import type { BrowserWindow } from 'electron'
import { registerCoreHandlers } from '../../ipc/register-core-handlers/register-core-handlers'
import { attachMainWindowServices } from '../../window/attach-main-window-services'
import { initTccPromptNotice } from '../../macos-permissions/macos-tcc-prompt-notice'
import { mainProcessState as state } from '../main-process-state'
import { emitPluginWorktreeLifecycle } from '../pty-startup/main-process-pty-startup'
import { resolveHostAgentBaseEnvironment } from '../../runtime/agent-session/environment/structured-agent-shell-environment'
import { isRecoveryReloadInFlight } from './main-window-lifecycle-flags'
import { quitFromUserCommand } from './main-window-actions'

let attachmentTail: Promise<void> = Promise.resolve()

export function attachMainWindowCoreServices(
  window: BrowserWindow,
  deps: {
    hostInitialization: Promise<void>
    markExpectedRendererReload: (webContentsId: number) => void
    recordRendererReload: (ignoreCache: boolean) => void
  }
): Promise<void> {
  const attachment = attachmentTail.then(() => installMainWindowCoreServices(window, deps))
  attachmentTail = attachment.catch(() => {})
  return attachment
}

async function installMainWindowCoreServices(
  window: BrowserWindow,
  deps: {
    hostInitialization: Promise<void>
    markExpectedRendererReload: (webContentsId: number) => void
    recordRendererReload: (ignoreCache: boolean) => void
  }
): Promise<void> {
  if (window.isDestroyed() || state.mainWindow !== window || state.isQuitting) {
    throw new Error('Main window closed while preparing services')
  }
  const store = state.store
  const runtime = state.core.runtime
  const automations = state.core.automations
  const keybindings = state.core.keybindings
  if (!store || !runtime || !automations || !keybindings) {
    throw new Error('Main window services must be initialized before attaching')
  }
  await registerCoreHandlers(
    store,
    runtime,
    window.webContents.id,
    automations,
    {
      resolveBaseEnvironment: () => resolveHostAgentBaseEnvironment(store.getSettings())
    },
    state.agentAwakeService ?? undefined,
    keybindings,
    {
      deferHostInitialization: true,
      hostInitialization: deps.hostInitialization,
      onRelaunchCommitted: () => {
        state.isQuitting = true
      },
      onQuit: quitFromUserCommand,
      rendererCheckpoint: state.core.rendererCheckpoint ?? undefined
    },
    state.core.pluginService ?? undefined,
    state.core.ensurePluginMarketplaceServices
      ? async () => {
          const ensure = state.core.ensurePluginMarketplaceServices
          if (!ensure) {
            throw new Error('Plugin marketplace services are not available')
          }
          const { marketplace, installer } = await ensure()
          return {
            marketplace,
            installer,
            ...(state.core.pluginAutoUpdater ? { autoUpdater: state.core.pluginAutoUpdater } : {}),
            ...(state.core.pluginInstallStatsService
              ? { installStats: state.core.pluginInstallStatsService }
              : {}),
            ...(state.core.pluginUpdateReviewNotices
              ? { reviewNotices: state.core.pluginUpdateReviewNotices }
              : {})
          }
        }
      : undefined
  )
  if (window.isDestroyed() || state.mainWindow !== window || state.isQuitting) {
    throw new Error('Main window closed while preparing services')
  }
  automations.start()
  await attachMainWindowServices(
    window,
    store,
    runtime,
    undefined,
    {
      hostInitialization: deps.hostInitialization,
      awaitLocalPtyStartup: () => state.localPtyStartupReady,
      awaitLocalPtyProviderStartup: () => state.localPtyProviderStartupReady,
      onBeforeRendererReload: ({ ignoreCache, webContentsId }) => {
        if (window.webContents.id === webContentsId) {
          deps.markExpectedRendererReload(webContentsId)
        }
        deps.recordRendererReload(ignoreCache)
      },
      // Recovery did-finish-load must skip orphan sweeping to preserve live PTYs (#5787).
      isRecoveryReloadInFlight,
      isServeMode: state.isServeMode,
      onWorktreeLifecycle: emitPluginWorktreeLifecycle
    }
  )
  if (window.isDestroyed() || state.mainWindow !== window || state.isQuitting) {
    throw new Error('Main window closed while preparing services')
  }
  // Attach durable diagnostic pulls now, defer process launch past first paint.
  initTccPromptNotice(window, { deferWatchUntilReadyToShow: true })
}
