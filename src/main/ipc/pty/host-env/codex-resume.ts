import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { AgentProviderSessionMetadata } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import type {
  CodexAccountSelectionTarget,
  CodexSessionResumePreparation,
  PrepareCodexSessionResume
} from './types'

export const CODEX_WINDOWS_RESTART_UNAVAILABLE = 'codex_windows_shared_history_restart_unavailable'
export const CODEX_WINDOWS_RESTART_KEPT_RUNNING = `${CODEX_WINDOWS_RESTART_UNAVAILABLE}:kept`

export type CodexResumeLaunch = {
  codexResumeHome: Extract<CodexSessionResumePreparation, { outcome: 'resume' }> | null
  command: string | undefined
  notifyResumeUnavailable: boolean
  droppedResumeArgv: boolean
  providerSession: AgentProviderSessionMetadata | null
}

export type PreparedCodexResumeHome = {
  providerSession: AgentProviderSessionMetadata
  preparation: Promise<CodexSessionResumePreparation | null>
}

export type PrepareCodexResumeHomeArgs = {
  connectionId?: string | null
  launchAgent?: TuiAgent
  providerSession?: AgentProviderSessionMetadata
  target: CodexAccountSelectionTarget
  launchEnv?: NodeJS.ProcessEnv
  useSelectedAccount?: boolean
  accountRestart?: Parameters<PrepareCodexSessionResume>[0]['accountRestart']
}

export function prepareCodexResumeHome(
  _prepareCodexSessionResume: PrepareCodexSessionResume | undefined,
  _args: PrepareCodexResumeHomeArgs
): PreparedCodexResumeHome | null {
  return null
}

/** Keep non-Codex preparation synchronous: an extra await changes pane-reservation race ordering. */
export function noCodexResumeLaunch(command: string | undefined): CodexResumeLaunch {
  return {
    codexResumeHome: null,
    command,
    notifyResumeUnavailable: false,
    droppedResumeArgv: false,
    providerSession: null
  }
}

export async function resolveCodexResumeLaunch(
  command: string | undefined,
  _preparation: PreparedCodexResumeHome
): Promise<CodexResumeLaunch> {
  return noCodexResumeLaunch(command)
}

export function droppedCodexResumeAgentCommand(launch: CodexResumeLaunch): string | undefined {
  return launch.droppedResumeArgv ? launch.command : undefined
}

export async function reconcileSharedRuntimeResumeHome(
  resumeHome: Extract<CodexSessionResumePreparation, { outcome: 'resume' }>,
  _resolveCurrent: () => string | null | Promise<string | null>
): Promise<string> {
  return resumeHome.codexHomePath
}

export function stripSequencedStartupResumeArgv<T extends Record<string, string> | undefined>(
  env: T,
  _launch: CodexResumeLaunch
): T {
  return env
}
