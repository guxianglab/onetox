import {
  CLI_CONVERSATION_ADOPTING_AGENTS,
  type CliConversationRowAgent
} from '../../../../../shared/agent-session/view/structured-agent-cli-conversation-adoption'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { structuredLaunchOwner } from '@/lib/agent-session/structured-agent-session-provisional-tab'
import { admitStructuredLaunchOnHost } from '@/lib/agent-session/launch/structured-agent-session-host-admission'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'

/** Try chats until one is not refused; an unreachable host keeps the requested chat so its launch reports the error. */
export async function adoptingAgentOnHost(
  rowAgent: CliConversationRowAgent,
  worktreeId: string,
  executionHostId?: ExecutionHostId
): Promise<TuiAgent> {
  // The adoption map still names deleted agents for rows that can no longer exist; adopt only retained chats.
  const candidates = CLI_CONVERSATION_ADOPTING_AGENTS[rowAgent].filter(
    (agent): agent is TuiAgent => agent === 'dsh' || agent === 'opencode' || agent === 'opencode2'
  )
  const [first, ...rest] = candidates
  if (first === undefined) {
    throw new Error(`No retained chat agent can adopt ${rowAgent} conversations.`)
  }
  const owner = structuredLaunchOwner(
    { route: 'structured-native-chat', ...(executionHostId ? { executionHostId } : {}) },
    worktreeId
  )
  const selector = toRuntimeWorktreeSelector(worktreeId)
  let agent: TuiAgent = first
  for (const next of rest) {
    if (
      !owner ||
      (await admitStructuredLaunchOnHost(owner.target, selector, agent)).kind !== 'declined'
    ) {
      return agent
    }
    agent = next
  }
  return agent
}
