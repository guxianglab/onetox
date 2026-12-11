import type {
  AgentProviderSessionMetadata,
  ResumableTuiAgent
} from '../../agent-session/lifecycle/agent-session-resume'
import type { TuiAgent } from '../catalog/tui-agent'

/** Launch choices that the resume command must retain instead of the current picker defaults. */
export function getAgentResumeLaunchModelArgs(
  agent: TuiAgent,
  tokens: readonly string[]
): string[] {
  if (agent !== 'claude' && agent !== 'antigravity') {
    return []
  }
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token.startsWith('--model=')) {
      return [token]
    }
    if (token === '--model' && index + 1 < tokens.length) {
      return [token, tokens[index + 1]]
    }
  }
  return []
}

/** Keep per-agent resume argv separate from session metadata; type-only imports avoid runtime cycles. */
export function getAgentResumeArgv(
  agent: ResumableTuiAgent,
  providerSession: AgentProviderSessionMetadata,
  _ompResumeFilePath?: string | null
): string[] | null {
  const id = providerSession.id
  switch (agent) {
    case 'claude':
      return providerSession.key === 'session_id'
        ? [
            'claude',
            ...(providerSession.effort ? ['--effort', providerSession.effort] : []),
            '--resume',
            id
          ]
        : null
    case 'codex':
      return providerSession.key === 'session_id' ? ['codex', 'resume', id] : null
    case 'antigravity':
      return providerSession.key === 'conversation_id' ? ['agy', '--conversation', id] : null
    case 'opencode':
      return providerSession.key === 'session_id' ? ['opencode', '--session', id] : null
    case 'opencode2':
      // Why: the launch command owns standalone/shared mode, including user overrides.
      return providerSession.key === 'session_id' ? ['opencode2', '--session', id] : null
    // DSH resumes by workspace path; callers must preserve cwd.
    // Pin the backend (dsh-tui 0.14+ boots its remembered one); joined so <0.14 can't read `dsh` as a prompt.
    case 'dsh':
      return providerSession.key === 'session_id'
        ? ['dsh-tui', '--backend=dsh', '--resume', id]
        : null
  }
}

/** CLI fork creates a new conversation ID so chat and terminal cannot write the same one. */
const FORK_ARGV: Partial<
  Record<ResumableTuiAgent, (providerSession: AgentProviderSessionMetadata) => string[] | null>
> = {
  claude: ({ id }) => ['claude', '--resume', id, '--fork-session'],
  codex: ({ id }) => ['codex', 'fork', id]
}

const FORKS_THROUGH_CHAT: ReadonlySet<string> = new Set<ResumableTuiAgent>([
  'opencode',
  'opencode2'
])

/** Whether "Resume in New CLI" can open a copy of this agent's conversations at all. A row's own
 *  gate (`aiVaultSessionCliForkWorktreeId`) also checks that its copy can be made. */
export function agentForksConversations(agent: string): boolean {
  return Object.hasOwn(FORK_ARGV, agent) || FORKS_THROUGH_CHAT.has(agent)
}

export function agentForksThroughChat(agent: string): boolean {
  return FORKS_THROUGH_CHAT.has(agent)
}

export function getAgentForkArgv(
  agent: ResumableTuiAgent,
  providerSession: AgentProviderSessionMetadata
): string[] | null {
  const forkArgv = FORK_ARGV[agent]
  return forkArgv && providerSession.key === 'session_id' ? forkArgv(providerSession) : null
}
