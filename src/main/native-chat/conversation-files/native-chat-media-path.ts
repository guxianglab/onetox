import type { AgentStatusIpcPayload } from '../../../shared/agent-status/contracts/agent-status-ipc-payload'
import type { AgentSessionConversationView } from '../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import type { RuntimeNativeChatFileContext } from '../../../shared/native-chat/file-access/native-chat-file-context'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'

export type NativeChatMediaPathResolution =
  | { kind: 'matched'; absolutePath: string }
  | { kind: 'ambiguous' }
  | { kind: 'none' }

export type NativeChatMediaPathRequest = {
  worktreeId: string
  worktreePath: string
  executionHostId: ExecutionHostId
  pathText: string
  context: RuntimeNativeChatFileContext
}

type MediaSources = {
  conversation(sessionId: string): AgentSessionConversationView | null
  providerRows(tabId: string): readonly AgentStatusIpcPayload[]
}

export async function resolveNativeChatMediaPath(
  _request: NativeChatMediaPathRequest,
  _sources: MediaSources
): Promise<NativeChatMediaPathResolution> {
  return { kind: 'none' }
}
