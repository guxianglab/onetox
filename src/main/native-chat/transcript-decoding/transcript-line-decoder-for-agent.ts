import type { AgentType } from '../../../shared/agent-status/contracts/agent-status-types'
import type { NativeChatMessage } from '../../../shared/native-chat/native-chat-types'

export type NativeChatLineDecoder = (line: string, fallbackId: string) => NativeChatMessage | null

/** The per-agent JSONL decoders went with their agents; opencode reads through its own store path. */
export function nativeChatLineDecoderForAgent(_agent: AgentType): NativeChatLineDecoder | null {
  return null
}
