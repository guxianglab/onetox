import type {
  AntigravityAccountsApi,
  ClaudeAccountsApi,
  CodexAccountsApi,
  CodexConfigSyncApi,
  DeepSeekCredentialsApi
} from './api/agent-accounts/agent-account-api'
import type { HooksApi } from './api/agent-hooks/agent-hook-api'
import type { SkillsApi } from './api/skills/agent-skill-api'
import type { AgentAwakeApi, AgentStatusApi } from './api/agent-status/agent-status-api'
import type { AppApi, E2EApi, PlatformApi } from './api/app-api'
import type { AutomationsApi } from './api/automations/automation-api'
import type { BrowserApi } from './api/browser/browser-api'
import type { CliApi } from './api/cli-install/cli-install-api'
import type { OrcaUninstallApi } from './api/orca-uninstall/orca-uninstall-api'
import type { CrashReportsApi, FeedbackApi } from './api/diagnostics/crash-report-api'
import type { DashboardApi, TerminalPreviewApi } from './api/window-ui/dashboard-api'
import type { DocPreviewApi } from './api/document-preview/doc-preview-api'
import type { EphemeralVmApi } from './api/cloud-workspaces/ephemeral-vm-api'
import type { ExportApi, FilesystemApi } from './api/filesystem/filesystem-api'
import type { GitInspectionApi } from './api/source-control/git-inspection-api'
import type { GitOperationApi } from './api/source-control/git-operation-api'
import type { GitLabApi } from './api/gitlab/gitlab-api'
import type { HostedReviewApi } from './api/hosted-review/hosted-review-api'
import type { NativeChatApi } from './api/native-chat/native-chat-api'
import type { OnboardingApi } from './api/onboarding/onboarding-api'
import type { OrcaProfileApi } from './api/profiles/orca-profile-api'
import type {
  ComputerUsePermissionsApi,
  DeveloperPermissionsApi,
  MacosTccPromptsApi,
  NotificationsApi
} from './api/desktop-permissions/os-permission-api'
import type { AppIconApi } from './api/window-ui/app-icon-api'
import type { PluginsApi } from './api/plugins/plugin-host-api'
import type { PreflightApi } from './api/preflight/preflight-api'
import type { BackgroundWorkerApi } from './api/diagnostics/background-worker-api'
import type { PtyApi } from './api/terminal/pty-api'
import type { ProjectGroupsApi, ProjectsApi, RepositoryApi } from './api/projects/repository-api'
import type { RuntimeApi } from './api/runtime/runtime-api'
import type { KeybindingsApi, SettingsApi } from './api/preferences/settings-api'
import type { ShellApi } from './api/terminal/shell-api'
import type { BotChangesApi } from './api/bot-changes-api'
import type { OauthLoopbackApi } from '../shared/oauth-loopback-ipc'
import type { SharedBotHostsApi } from './api/shared-bot-hosts-api'
import type { AvatarGenerationApi } from '../shared/avatar-generation/avatar-generation-contract'
import type { DiagnosticsApi, MemoryApi, TelemetryApi } from './api/diagnostics/telemetry-api'
import type { UiCommandEventApi } from './api/window-ui/ui-command-event-api'
import type { HistorySwipeUiApi } from './api/window-ui/ui-history-swipe-api'
import type { StartupDraftUiApi } from './api/window-ui/ui-startup-draft-api'
import type { UiWindowApi } from './api/window-ui/ui-window-api'
import type { BotLinkEventApi } from './api/bot-link-event-api'
import type { WorkspaceCleanupApi, WorkspaceSpaceApi } from './api/workspaces/workspace-cleanup-api'
import type {
  LocalhostWorktreeLabelsApi,
  WorkspacePortsApi
} from './api/workspaces/workspace-port-api'
import type { LinkPreviewApi } from './api/link-preview/link-preview-api'
import type { WorkspaceSessionApi } from './api/workspaces/workspace-session-api'
import type {
  FolderWorkspacesApi,
  SparsePresetsApi,
  WorktreeApi
} from './api/workspaces/worktree-api'

// Flattens contracts that share one PreloadApi key: an intersection is not type-identical to the flat shape.
type Merged<T> = { [K in keyof T]: T[K] }

export type PreloadApi = {
  app: AppApi
  orcaProfiles: OrcaProfileApi
  platform: PlatformApi
  e2e: E2EApi
  repos: RepositoryApi
  projects: ProjectsApi
  projectGroups: ProjectGroupsApi
  folderWorkspaces: FolderWorkspacesApi
  sparsePresets: SparsePresetsApi
  worktrees: WorktreeApi
  workspaceCleanup: WorkspaceCleanupApi
  workspaceSpace: WorkspaceSpaceApi
  workspacePorts: WorkspacePortsApi
  linkPreview: LinkPreviewApi
  pty: PtyApi
  feedback: FeedbackApi
  crashReports: CrashReportsApi
  export: ExportApi
  hostedReview: HostedReviewApi
  gl: GitLabApi
  telemetryTrack: TelemetryApi['telemetryTrack']
  telemetrySetOptIn: TelemetryApi['telemetrySetOptIn']
  diagnostics: DiagnosticsApi
  telemetryGetConsentState: TelemetryApi['telemetryGetConsentState']
  telemetryAssignBrowserExtensionsBanner: TelemetryApi['telemetryAssignBrowserExtensionsBanner']
  telemetryAcknowledgeBanner: TelemetryApi['telemetryAcknowledgeBanner']
  settings: SettingsApi
  agentAwake: AgentAwakeApi
  localhostWorktreeLabels: LocalhostWorktreeLabelsApi
  keybindings: KeybindingsApi
  codexAccounts: CodexAccountsApi
  claudeAccounts: ClaudeAccountsApi
  /** Absent from the web client, whose host's own window moves the host's terminals. */
  antigravityAccounts?: AntigravityAccountsApi
  cli: CliApi
  orcaUninstall: OrcaUninstallApi
  codexConfigSync: CodexConfigSyncApi
  preflight: PreflightApi
  notifications: NotificationsApi
  onboarding: OnboardingApi
  dashboard: DashboardApi
  terminalPreview: TerminalPreviewApi
  macosTccPrompts: MacosTccPromptsApi
  developerPermissions: DeveloperPermissionsApi
  computerUsePermissions: ComputerUsePermissionsApi
  shell: ShellApi
  botChanges: BotChangesApi
  /** Desktop only: catches local loopback OAuth redirects and relays them to remote hosts. */
  oauthLoopback?: OauthLoopbackApi
  sharedBotHosts: SharedBotHostsApi
  avatarGeneration: AvatarGenerationApi
  skills: SkillsApi
  appIcon: AppIconApi
  browser: BrowserApi
  hooks: HooksApi
  ephemeralVm: EphemeralVmApi
  session: WorkspaceSessionApi['session']
  notebook: FilesystemApi['notebook']
  docPreview: DocPreviewApi['docPreview']
  memory: MemoryApi
  nativeChat: NativeChatApi
  fs: FilesystemApi['fs']
  git: Merged<GitInspectionApi & GitOperationApi>
  ui: Merged<
    UiCommandEventApi & UiWindowApi & BotLinkEventApi & StartupDraftUiApi & HistorySwipeUiApi
  >
  runtime: RuntimeApi['runtime']
  runtimeEnvironments: RuntimeApi['runtimeEnvironments']
  opencodeGoCredentials: {
    getStatus: () => Promise<{ apiKeyConfigured: boolean }>
    saveApiKey: (key: string) => Promise<{ apiKeyConfigured: boolean }>
    clearApiKey: () => Promise<{ apiKeyConfigured: boolean }>
  }
  deepseekCredentials: DeepSeekCredentialsApi
  /** Desktop only: heavy background work paused after repeated crashes. */
  backgroundWorker?: BackgroundWorkerApi
  automations: AutomationsApi
  pwsh: RuntimeApi['pwsh']
  gitBash: RuntimeApi['gitBash']
  plugins: PluginsApi
  agentStatus: AgentStatusApi
}

declare global {
  // oxlint-disable-next-line typescript-eslint/consistent-type-definitions -- declaration merging requires interface
  interface Window {
    api: PreloadApi
  }
}
