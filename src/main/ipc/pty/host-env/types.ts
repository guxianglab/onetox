import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { AgentProviderSessionMetadata } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { NetworkProxySettings } from '../../../../shared/network/network-proxy'

export type ClaudeRuntimeAuthPreparation = {
  envPatch?: Record<string, string>
  configDir?: string | null
  credentialsPath?: string | null
  accountId?: string | null
}

export type ClaudeAccountSelectionTarget = {
  runtime: 'host' | 'wsl'
  wslDistro?: string | null
}

export type CodexAccountSelectionTarget = {
  runtime: 'host' | 'wsl'
  wslDistro?: string | null
}

export type CodexPaneHomeRoute = {
  codexHomePath: string | null
  accountId?: string | null
}

export type CodexSessionResumePreparation =
  | {
      outcome: 'resume'
      codexHomePath: string
      windowsRestartKeptOldAccount?: boolean
      requiredCodexHomePath?: string
    }
  | {
      outcome: 'fresh'
      claimedCodexProvenance?: boolean
    }

export type BuildPtyHostEnvOptions = {
  isPackaged: boolean
  resourcesPath?: string
  userDataPath: string
  launchCommand?: string
  /** Trusted agent identity for wrapped commands that cannot be recognized from text. */
  launchAgent?: TuiAgent
  /** Selected execution shell, which may differ from inherited SHELL. */
  shellPath?: string
  isWsl?: boolean
  agentStatusHooksEnabled: boolean
  /** CLIs found on this host's PATH; a plain shell installs only these agents' plugins. */
  agentsOnPath?: ReadonlySet<TuiAgent>
  /** Per-agent opt-out; disabled agents must not receive managed extensions. */
  disabledTuiAgents?: Iterable<unknown> | null
  networkProxySettings?: NetworkProxySettings
  /** Headless paired runtimes hand browser launches to the client-hosted Orca browser. */
  routeBrowserOpensToClient?: boolean
  /** The daemon reapplies the Git credential guard after merging its inherited env, so askpass reflects the final pane env. */
  deferGitConfigGuardToDaemon?: boolean
}

export type CodexHomeLaunchContext = {
  unavailableManagedHomePath?: string
  launchesCodex?: boolean
}

export type GetSelectedCodexHomePath = (
  target?: CodexAccountSelectionTarget,
  launchEnv?: NodeJS.ProcessEnv,
  launchContext?: CodexHomeLaunchContext
) => string | null | Promise<string | null>

export type PrepareCodexSessionResume = (args: {
  providerSession: AgentProviderSessionMetadata
  target: CodexAccountSelectionTarget
  launchEnv?: NodeJS.ProcessEnv
  useSelectedAccount?: boolean
  accountRestart?: {
    ptyId: string
    homeRoute?: CodexPaneHomeRoute
    allowIdlePreStopCheck?: boolean
    stop: () => Promise<void>
  }
}) => Promise<CodexSessionResumePreparation | null>

export type CodexHomePtySpawnedLifecycleArgs = {
  id: string
  codexHomePath: string | null
  reattached?: boolean
  reattachedHomeRoute?: CodexPaneHomeRoute | null
  launchEnv?: NodeJS.ProcessEnv
  startedAt?: Date
  startedSequence?: number
}

let ptyLifecycleSequence = 0

export function allocatePtyLifecycleSequence(): number {
  return ++ptyLifecycleSequence
}

export type PrepareClaudeAuth = (
  target?: ClaudeAccountSelectionTarget
) => Promise<ClaudeRuntimeAuthPreparation>
