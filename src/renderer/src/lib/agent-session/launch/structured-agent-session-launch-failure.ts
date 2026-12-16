// The failed start's refusal and host-composed authentication guidance.

import {
  readAgentSessionRefusalReference,
  type AgentSessionRefusalReference
} from '../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import type { AgentSessionConversationOwner } from '../../../../../shared/agent-session/failures/agent-session-refusal-details'
import {
  agentSessionRefusalFailure,
  readAgentSessionErrorRefusal,
  type AgentSessionWriteRefusal
} from '../../../../../shared/agent-session/failures/agent-session-write-failure'
import { translate } from '@/i18n/i18n'
import {
  StructuredAgentSessionCreateRefusalError,
  StructuredAgentSessionCreateSourceFailedError
} from './structured-agent-session-launch-errors'

export type StructuredLaunchFailure = AgentSessionWriteRefusal & {
  /** Words that replace the refusal's generic cause: the host's sign-in guidance, or why this
   *  workspace can't run the chat. */
  causeText?: string
  /** The chat the refusal named as holding the conversation; null when it named none. */
  owner?: AgentSessionConversationOwner | null
  /** The host's word for why it can't run the chat here (`wsl`, `remote`), when it gave one. */
  hostReason?: string
}

/** Why a host said it can't run a chat in this workspace, and what to do instead. */
export function structuredChatUnavailableText(reason?: string): string {
  return reason === 'wsl'
    ? translate(
        'components.native-chat.explicitChatWsl',
        'Chat is not available in WSL. Open the agent in a terminal instead.'
      )
    : reason === 'remote'
      ? translate(
          'components.native-chat.explicitChatSsh',
          'Chat is not available over SSH. Open the agent in a terminal instead.'
        )
      : reason === 'windows'
        ? translate(
            'components.native-chat.explicitChatWindows',
            "This agent's chat isn't available on Windows yet. Open it in a terminal instead."
          )
        : reason === 'workspace-access'
          ? translate(
              'components.native-chat.explicitChatWorkspaceAccess',
              "OneTox doesn't have permission to open this workspace folder. Check the folder's permissions and try again."
            )
          : translate(
              'components.native-chat.explicitChatUnavailable',
              'This workspace cannot run the chat. Check the agent installation or open it in a terminal.'
            )
}

/** A toast's words for a declined chat. */
export function structuredChatUnavailableToast(
  reason: string | undefined,
  _worktreeId: string | null | undefined
): { description: string; action?: { label: string; onClick: () => void } } {
  return { description: structuredChatUnavailableText(reason) }
}

/** The host's refusal behind a failed launch; undefined when the failure carried none. */
export function structuredLaunchFailure(error: unknown): StructuredLaunchFailure | undefined {
  if (error instanceof StructuredAgentSessionCreateSourceFailedError) {
    return {
      kind: 'refused',
      code: 'structured_agent_session_unsupported',
      causeText: error.causeText
    }
  }
  if (error instanceof StructuredAgentSessionCreateRefusalError && error.hostReason) {
    return {
      kind: 'refused',
      code: 'structured_agent_session_unsupported',
      causeText: structuredChatUnavailableText(error.hostReason),
      hostReason: error.hostReason
    }
  }
  const refusal = launchRefusal(error)
  if (!refusal) {
    return undefined
  }
  // Kept here because the write failure drops the owner, which alone tells a chat from a terminal.
  const holds =
    refusal.code === 'agent_session_conflict' || refusal.code === 'agent_session_ownership_unknown'
  const failure = {
    ...agentSessionRefusalFailure(refusal),
    ...(holds ? { owner: refusal.details?.owner ?? null } : {})
  }
  const message = error instanceof Error ? error.message : undefined
  return failure.code === 'agent_session_operation_invalid' &&
    failure.details?.reason === 'notSignedIn' &&
    message &&
    message !== failure.code
    ? { ...failure, causeText: message }
    : failure
}

/** The chat a refused takeover names as already holding the conversation: the host's ownership
 *  index, which a write failure does not keep. */
export function structuredLaunchConversationOwner(
  error: unknown
): AgentSessionConversationOwner | undefined {
  const details = launchRefusal(error)?.details
  return details && 'owner' in details ? details.owner : undefined
}

function launchRefusal(error: unknown): AgentSessionRefusalReference | undefined {
  return error instanceof Error && 'refusal' in error
    ? readAgentSessionRefusalReference(error.refusal)
    : readAgentSessionErrorRefusal(error)
}
