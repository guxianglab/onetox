import type { AgentType } from '../../../shared/agent-status/contracts/agent-status-types'
import type { NativeChatMessage } from '../../../shared/native-chat/native-chat-types'

export type NativeChatTurnEvidence = {
  state: 'working' | 'completed'
  replyIndex?: number
}

export type NativeChatTurnEvidenceObserver = {
  observe(line: string, fallbackId: string, offset: number, message: NativeChatMessage | null): void
  result(offsets: readonly number[]): NativeChatTurnEvidence | undefined
}

/** Claude's and Codex's turn-evidence observers went with their agents; no retained agent proves a turn. */
export function nativeChatTurnEvidenceObserverForAgent(
  _agent: AgentType
): NativeChatTurnEvidenceObserver | null {
  return null
}
