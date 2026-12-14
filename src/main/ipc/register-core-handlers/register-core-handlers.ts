import { app } from 'electron'
import { registerAppHandlers } from '../app'
import { registerBunAotRuntimeHandlers } from '../bun-aot-runtime'
import { installProjectRuntimeGitRouter } from '../../workspaces/execution-host/project-runtime-git-router'
import type { Store } from '../../persistence/loading-store/store'
import { resolveDesktopAuthorizedPath } from '../filesystem/access/local-file-access-resolution'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { registerFilesystemHandlers } from '../filesystem/filesystem'
import type { CommitMessageAgentEnvironmentResolvers } from '../../text-generation/execution/commit-message-agent-environment'
import { registerFilesystemWatcherHandlers } from '../filesystem/watchers/filesystem-watcher-handlers'
import { registerLazyGitLabHandlers } from '../source-control/lazy-gitlab-handlers'
import { registerRuntimeHandlers } from '../runtime'
import { registerRuntimeHostHandlers } from './runtime-host-handler-registration'
import { registerLazyNativeChatHandlers } from '../lazy-native-chat-handlers'
import { registerLazyNativeChatFrameCaptureHandler } from '../../window/capture/lazy-native-chat-frame-capture'
import { registerNotificationHandlers } from '../notifications/notifications'
import { setAgentBrowserBridgeRef, registerBrowserHandlers } from '../browser/browser'
import { setTrustedBrowserRendererWebContentsId } from '../browser/browser-renderer-trust'
import { registerSessionHandlers } from '../session'
import { registerSettingsHandlers } from '../settings/settings'
import { installFloatingWorkspaceKeybindingSync } from '../../keybindings/floating-workspace-keybinding-sync'
import {
  registerLazySkillDeleteIpcHandlers,
  registerLazySkillsHandlers
} from '../skills/lazy-skills-handlers'
import { registerLazyWorkspacePortHandlers } from '../ports/lazy-workspace-ports-handlers'
import { registerLazyAutomationHandlers } from '../lazy-automations-handlers'
import { registerLazyKeybindingHandlers } from '../lazy-keybindings-handlers'
import { registerTelemetryHandlers } from '../telemetry'
import { registerPluginHandlers } from '../plugins/plugins'
import { registerUIHandlers, setTrustedUIRendererWebContentsId } from '../ui'
import { registerOrcaProfileHandlers } from '../profiles/orca-profiles'
import { registerAgentHookHandlers } from '../agent-hooks/agent-hooks'
import { getPtyIdForPaneKey } from '../pty/pane/key-state'
import { registerLazyClipboardHandlers } from '../../window/clipboard/lazy-clipboard-ipc-handlers'
import { setTrustedClipboardRendererWebContentsId } from '../../window/clipboard/clipboard-ipc-sender-trust'
import { isDashboardPopoutRenderer } from '../../window/dashboard-popout-window'
import type { AutomationService } from '../../automations/automation-service'
import type { AgentAwakeService } from '../../power/agent-awake-service'
import type { KeybindingService } from '../../keybindings/keybinding-service'
import type { PluginService } from '../../plugins/plugin-service'
import type { PluginMarketplaceHandlerServicesSource } from '../plugins/lazy-plugin-marketplaces-ipc'
import {
  closeNotificationDismissalsBeforeRelaunch,
  type CoreHandlerLifecycleOptions
} from './core-handler-lifecycle'
import { registerLazyRareIpcHandlers } from './lazy-rare-ipc-handlers'
import { registerLazyAccountAndDiagnosticIpcHandlers } from './lazy-account-and-diagnostic-ipc-handlers'
import { registerLazySecondaryIpcHandlers } from './lazy-secondary-ipc-handlers'
import { registerLazySetupIpcHandlers } from './lazy-setup-ipc-handlers'

let registration: Promise<void> | null = null

export async function registerCoreHandlers(
  store: Store,
  runtime: OrcaRuntimeService,
  mainWindowWebContentsId: number | null = null,
  automations?: AutomationService,
  commitMessageAgentEnv?: CommitMessageAgentEnvironmentResolvers,
  agentAwakeService?: AgentAwakeService,
  keybindings?: KeybindingService,
  lifecycleOptions: CoreHandlerLifecycleOptions = {},
  pluginService?: PluginService,
  marketplaceServices?: PluginMarketplaceHandlerServicesSource
): Promise<void> {
  // macOS activation can replace the window without ending the app; refresh trusted IDs but register IPC once.
  setTrustedBrowserRendererWebContentsId(mainWindowWebContentsId)
  setTrustedClipboardRendererWebContentsId(mainWindowWebContentsId)
  setTrustedUIRendererWebContentsId(mainWindowWebContentsId)
  setAgentBrowserBridgeRef(runtime.getAgentBrowserBridge())
  const { rendererCheckpoint } = lifecycleOptions
  if (!rendererCheckpoint) {
    throw new Error('Renderer shutdown checkpoint must be composed before core handlers')
  }
  return (registration ??= (async () => {
    registerAppHandlers(store, {
      rendererCheckpoint,
      onBeforeRelaunch: lifecycleOptions.onBeforeRelaunch,
      onRelaunchCommitted: lifecycleOptions.onRelaunchCommitted,
      onQuit: lifecycleOptions.onQuit,
      // Restart/profile switching closes this through will-quit; this callback covers relaunch exit.
      onBeforeRelaunchExit: () => closeNotificationDismissalsBeforeRelaunch(runtime)
    })
    registerBunAotRuntimeHandlers(store)
    registerLazyRareIpcHandlers(store)
    registerLazySetupIpcHandlers(store, keybindings)
    registerAgentHookHandlers(runtime, { getPtyIdForPaneKey })
    registerLazyAccountAndDiagnosticIpcHandlers()
    registerLazyGitLabHandlers(store)
    registerLazySecondaryIpcHandlers(store, runtime, keybindings)
    registerNotificationHandlers(store, runtime)
    registerSettingsHandlers(store, agentAwakeService)
    registerLazySkillsHandlers(store, runtime)
    registerLazySkillDeleteIpcHandlers(store, runtime)
    if (automations) {
      registerLazyAutomationHandlers(store, automations)
    }
    if (keybindings) {
      registerLazyKeybindingHandlers(keybindings, () => {
        void pluginService?.reconcileActivationState()
      })
      // Registration runs once per app; quitting stops the listener with the store it watches.
      app.once(
        'will-quit',
        installFloatingWorkspaceKeybindingSync({
          store,
          keybindings,
          onChanged: () => pluginService?.reconcileActivationState()
        })
      )
    }
    if (pluginService) {
      registerPluginHandlers(store, pluginService, marketplaceServices)
    }
    registerTelemetryHandlers(store)
    registerOrcaProfileHandlers(store, {
      onBeforeRelaunch: lifecycleOptions.onBeforeRelaunch,
      onRelaunchCommitted: lifecycleOptions.onRelaunchCommitted
    })
    registerBrowserHandlers(store)
    registerSessionHandlers(store, runtime)
    registerUIHandlers(store, { isDashboardPopoutRenderer })
    registerLazyWorkspacePortHandlers(store)
    registerFilesystemHandlers(store, commitMessageAgentEnv)
    registerFilesystemWatcherHandlers()
    registerRuntimeHandlers(runtime)
    const hostsReady = registerRuntimeHostHandlers(store, lifecycleOptions.hostInitialization)
    installProjectRuntimeGitRouter(store)
    registerLazyNativeChatHandlers()
    registerLazyNativeChatFrameCaptureHandler()
    registerLazyClipboardHandlers((path) => resolveDesktopAuthorizedPath(path, store), {
      localChatAttachmentStore: async () => {
        const [
          { ensureStructuredAgentSessionHostUnlessRefused },
          { getAgentSessionAttachmentStore }
        ] = await Promise.all([
          import('../../runtime/agent-session/installation/structured-agent-session-host-refusal'),
          import('../../native-chat/agent-session-attachments/agent-session-attachment-store-registry')
        ])
        await ensureStructuredAgentSessionHostUnlessRefused(() =>
          runtime.ensureStructuredAgentSessionHost()
        )
        return getAgentSessionAttachmentStore()
      }
    })
    void hostsReady.catch((error: unknown) =>
      console.warn('[startup] Host initialization failed:', error)
    )
    if (!lifecycleOptions.deferHostInitialization) {
      await hostsReady
    }
  })())
}
