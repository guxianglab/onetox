// Whether a CLI conversation pane may offer "continue in chat", shared by the tab bar and the pane projection.

import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'

import { resolvePaneLastAgentConversation } from '../../../lib/agent-session/identity/pane-agent-conversations'
import {
  adoptsCliConversations,
  CLI_CONVERSATION_ADOPTING_AGENTS,
  hostSupportsCliConversationResume
} from '../../../../../shared/agent-session/view/structured-agent-cli-conversation-adoption'
import type { AgentType } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { structuredAgentSessionLaunchFeasible } from '@/lib/agent-session/launch/routing/agent-session-launch-plan'
import { hostCapabilitiesFrom } from '@/lib/agent-session/launch/routing/agent-launch-route-input'
import { workspaceKindForWorktreeId } from '../../../../../shared/agent-launch/contracts/workspace-launch-kind'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'

/** A native chat tab's session and the agent recorded when it was created. */
export type NativeChatTabSession = {
  sessionId: string
  agent: AgentType | undefined
}

/** Null when the pane has nothing to move; `host-update-required` when its host predates chat resume. */
export type PaneResumeInNewChatOffer = 'available' | 'host-update-required' | null

/** The pane's conversation and whether its host can take it over in a chat. */
export function resolvePaneResumeInNewChatOffer(
  state: AppState,
  statuses: RuntimeStatuses,
  pane: { worktreeId: string; paneKey: string }
): PaneResumeInNewChatOffer {
  const conversation = resolvePaneLastAgentConversation(state, pane, adoptsCliConversations)
  if (!conversation) {
    return null
  }
  if (
    !CLI_CONVERSATION_ADOPTING_AGENTS[conversation.agent].some((agent) =>
      structuredAgentSessionLaunchFeasible(state, {
        agent,
        workspace: {
          kind: workspaceKindForWorktreeId(conversation.worktreeId),
          worktreeId: conversation.worktreeId
        },
        settings: state.settings
      })
    )
  ) {
    return null
  }
  if (conversation.executionHostId === LOCAL_EXECUTION_HOST_ID) {
    return 'available'
  }
  // Older hosts' create schemas reject resumeFrom or lack the agent's importer; unverified capabilities offer nothing yet.
  const capabilities = hostCapabilitiesFrom(statuses, conversation.executionHostId)
  if (!capabilities) {
    return null
  }
  return hostSupportsCliConversationResume(conversation.agent, capabilities)
    ? 'available'
    : 'host-update-required'
}

export function canPaneOfferResumeInNewChat(
  state: AppState,
  statuses: RuntimeStatuses,
  pane: { worktreeId: string; paneKey: string }
): boolean {
  return resolvePaneResumeInNewChatOffer(state, statuses, pane) !== null
}
