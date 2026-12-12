import type { PreloadApi } from '../../../preload/api-types'
import { createWebE2EApi } from './preload-api/app/web-e2e-api'
import {
  createDeepSeekCredentialsApi,
  createOpenCodeGoCredentialsApi
} from './preload-api/agents/web-agent-accounts-api'
import { createWebAgentStatusApi } from './preload-api/agents/web-agent-status-api'
import { createWebAppApi } from './preload-api/app/web-app-api'
import { createBrowserApi } from './preload-api/browser/web-browser-api'
import { createCliApi } from './preload-api/host-capabilities/web-cli-api'
import { createWebDiagnosticsApi } from './preload-api/diagnostics/web-diagnostics-api'
import { withFallback } from './preload-api/web-fallback-api'
import { createFileApi } from './preload-api/filesystem/web-filesystem-api'
import { createGitApi } from './preload-api/git/web-git-api'
import { createGitLabApi } from './preload-api/gitlab/web-gitlab-api'
import {
  createComputerUsePermissionsApi,
  createDeveloperPermissionsApi,
  createPreflightApi,
  createSkillsApi
} from './preload-api/host-capabilities/web-host-capability-api'
import { createWebKeybindingsApi } from './preload-api/keybindings/web-keybindings-api'
import { createMacosTccPromptsApi } from './preload-api/host-capabilities/web-macos-tcc-api'
import { createWebNativeChatApi } from './preload-api/agents/web-native-chat-api'
import { createNotificationsApi } from './preload-api/app/web-notifications-api'
import { createWebOnboardingApi } from './preload-api/app/web-onboarding-api'
import { createWebOrcaProfilesApi } from './preload-api/app/web-orca-profiles-api'
import { createWebPlatformApi } from './preload-api/host-capabilities/web-platform-api'
import { createWebPluginsApi } from './preload-api/host-capabilities/web-plugins-api'
import { createReposApi } from './preload-api/workspaces/web-repositories-api'
import { createHooksApi, createRuntimeNamespaceApi } from './preload-api/web-review-api'
import { callRuntimeResult } from './runtime/client/web-runtime-calls'
import { createWebRuntimeApi } from './preload-api/runtime/web-runtime-api'
import { createRuntimeEnvironmentsApi } from './preload-api/runtime/web-runtime-environments-api'
import { webRuntimeState } from './runtime/client/web-runtime-session'
import { createWebSettingsApi } from './preload-api/preferences/web-settings-api'
import { createShellApi } from './preload-api/browser/web-shell-api'
import { createWebTelemetryApi } from './preload-api/diagnostics/web-telemetry-api'
import { createPtyApi } from './preload-api/host-capabilities/web-terminal-api'
import { createWebUiApi } from './preload-api/preferences/web-ui-api'
import { createWebWorkspacePortsApi } from './preload-api/host-capabilities/web-workspace-ports-api'
import { createWebLinkPreviewApi } from './preload-api/browser/web-link-preview-api'
import { createWorkspaceCleanupApi } from './preload-api/workspaces/web-workspace-cleanup-api'
import { createWebWorkspaceSessionApi } from './preload-api/workspaces/web-workspace-session-api'
import { createWorktreesApi } from './preload-api/workspaces/web-worktrees-api'
import { readStoredWebRuntimeEnvironment } from './pairing/web-runtime-environment'

export function installWebPreloadApi(): void {
  webRuntimeState.activeEnvironment = readStoredWebRuntimeEnvironment()
  const webWindow = window as unknown as { __ORCA_WEB_CLIENT__?: boolean }
  webWindow.__ORCA_WEB_CLIENT__ = true
  window.api = withFallback(createWebPreloadApi(), []) as PreloadApi
}

function createWebPreloadApi(): Omit<Partial<PreloadApi>, 'settings' | 'plugins'> & {
  settings: Partial<PreloadApi['settings']>
  plugins: Partial<PreloadApi['plugins']>
} {
  return {
    ...createWebAppApi(),
    ...createWebPlatformApi(),
    ...createWebWorkspacePortsApi(),
    linkPreview: createWebLinkPreviewApi(),
    ...createWebOrcaProfilesApi(),
    ...createWebE2EApi(),
    ...createWebSettingsApi(),
    keybindings: createWebKeybindingsApi(),
    ui: createWebUiApi(),
    plugins: createWebPluginsApi(),
    ...createWebDiagnosticsApi(),
    ...createWebWorkspaceSessionApi(),
    ...createWebOnboardingApi(),
    runtime: createWebRuntimeApi(),
    nativeChat: createWebNativeChatApi(),
    runtimeEnvironments: createRuntimeEnvironmentsApi(),
    repos: createReposApi(),
    worktrees: createWorktreesApi(),
    workspaceCleanup: createWorkspaceCleanupApi(),
    fs: createFileApi(),
    git: createGitApi(),
    browser: createBrowserApi(),
    gl: createGitLabApi(),
    hostedReview: createRuntimeNamespaceApi('hostedReview'),
    hooks: createHooksApi(),
    memory: {
      getSnapshot: () => Promise.resolve(null),
      // The web client reads no local host, so it has nothing to warn about.
      readPerfNoticeSignals: () => Promise.resolve(null),
      countHiddenBrowserPages: () => Promise.resolve(0),
      // Browser pages have no native-window veto; document visibility owns admission.
      resourceWindowVisible: () => Promise.resolve(true),
      onResourceWindowVisibility: () => () => {}
    },
    preflight: createPreflightApi(),
    notifications: createNotificationsApi(),
    opencodeGoCredentials: createOpenCodeGoCredentialsApi(),
    deepseekCredentials: createDeepSeekCredentialsApi(),
    cli: createCliApi(),
    macosTccPrompts: createMacosTccPromptsApi(),
    developerPermissions: createDeveloperPermissionsApi(),
    computerUsePermissions: createComputerUsePermissionsApi(),
    shell: createShellApi(),
    skills: createSkillsApi(),
    pty: createPtyApi(),
    pwsh: {
      isAvailable: () => callRuntimeResult<boolean>('host.pwsh.isAvailable').catch(() => false)
    },
    gitBash: {
      isAvailable: () => callRuntimeResult<boolean>('host.gitBash.isAvailable').catch(() => false)
    },
    ...createWebAgentStatusApi(),
    ...createWebTelemetryApi()
  }
}
