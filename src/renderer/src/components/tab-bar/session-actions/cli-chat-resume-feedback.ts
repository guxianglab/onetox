import { toast } from 'sonner'
import { useAppStore } from '@/store/index'
import { translate } from '@/i18n/i18n'
import {
  structuredLaunchConversationOwner,
  structuredLaunchFailure
} from '@/lib/agent-session/launch/structured-agent-session-launch-failure'
import { openStructuredSession } from '@/lib/agent-session/open/open-structured-session'
import { agentSessionWriteFailureText } from '../../native-chat/messages/notices/agent-session-write-notice-text'
import { structuredAgentLabel } from '@/lib/agent-session/launch/structured-agent-session-launch-label'
import { retryStructuredAgentSessionLaunch } from '@/lib/agent-session/launch/structured-agent-session-launch'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AgentSessionConversationOwner } from '../../../../../shared/agent-session/failures/agent-session-refusal-details'
import type { CliConversationRowAgent } from '../../../../../shared/agent-session/view/structured-agent-cli-conversation-adoption'
import type { CliChatResumeSource } from './cli-chat-resume-source'

/** What to do while the conversation's CLI agent has not exited yet. */
export function cliConversationExitGuidance(
  agent: CliConversationRowAgent,
  fromTerminal = false
): string {
  const values = { agent: structuredAgentLabel(agent) }
  return fromTerminal
    ? translate(
        'components.native-chat.resumeInNewChat.exitUnconfirmedFromTerminal',
        '{{agent}} is still running this conversation in this terminal. Quit {{agent}} here, then open this conversation from Session History.',
        values
      )
    : translate(
        'components.native-chat.resumeInNewChat.exitUnconfirmed',
        '{{agent}} is running this conversation in another terminal. Quit it there or close that terminal, then try again.',
        values
      )
}

/** Main's answer to a chat that already holds the conversation: open it when openOwner, else say so. */
export async function reportCliChatResumeOwner(
  owner: AgentSessionConversationOwner | undefined,
  openOwner: boolean,
  target: RuntimeClientTarget
): Promise<void> {
  if (openOwner && owner) {
    await openStructuredSession({ structuredSession: owner }, undefined, target)
    return
  }
  toast.error(
    translate(
      'auto.components.right.sidebar.AiVaultPanel.resumeInChatConflict',
      'Another chat is already holding this conversation.'
    )
  )
}

export function reportCliChatResumeTerminalChanged(source: CliChatResumeSource): void {
  toast.error(
    translate(
      'components.native-chat.resumeInNewChat.terminalChanged',
      'The terminal running {{agent}} changed before it closed, so OneTox left it open. Try again.',
      { agent: structuredAgentLabel(source.agent) }
    )
  )
}

/** After the terminal closed, open the chat that holds the conversation in place of the failed one. */
export async function reportCliChatResumeFailureInChat(
  error: unknown,
  target: RuntimeClientTarget,
  dropChat: () => void
): Promise<void> {
  const owner = structuredLaunchConversationOwner(error)
  if (owner) {
    dropChat()
    await openStructuredSession({ structuredSession: owner }, undefined, target)
  }
}

/** The host found no history to open for the conversation: none saved, or none it can reach. */
function canRestartMissingConversation(error: unknown): boolean {
  const refusal = structuredLaunchFailure(error)
  return (
    refusal?.code === 'agent_session_identity_required' &&
    refusal.details?.reason === 'transcriptNotFound'
  )
}

/** Restart the replacement chat fresh when the conversation's history is missing. */
export async function recoverMissingConversation(
  error: unknown,
  source: CliChatResumeSource,
  chatTabId: string | null
): Promise<boolean> {
  if (!canRestartMissingConversation(error)) {
    return false
  }
  const chatSessionId = (
    useAppStore.getState().unifiedTabsByWorktree[source.workspaceId] ?? []
  ).find((tab) => tab.id === chatTabId)?.entityId
  return (
    !!chatSessionId &&
    retryStructuredAgentSessionLaunch(source.workspaceId, chatSessionId, { fresh: true })
  )
}

export async function reportCliChatResumeFailure(
  source: CliChatResumeSource,
  error: unknown,
  openOwner: boolean,
  target: RuntimeClientTarget,
  closing = false
): Promise<void> {
  const refusal = structuredLaunchFailure(error)
  const values = { agent: structuredAgentLabel(source.agent) }
  if (closing) {
    toast.error(
      translate(
        'components.native-chat.resumeInNewChat.terminalExitUnproven',
        "OneTox closed {{agent}}'s terminal but couldn't confirm it stopped, so the chat didn't open. Check the host connection, then open the conversation from Session History.",
        values
      )
    )
    return
  }
  const row = useAppStore.getState().agentStatusByPaneKey.get(source.paneKey)
  const inThisTerminal = !!row && row.providerSession?.id === source.providerSessionId
  if (
    refusal?.code === 'agent_session_conflict' ||
    refusal?.code === 'agent_session_ownership_unknown'
  ) {
    const owner = refusal.owner ?? undefined
    if (
      refusal.code === 'agent_session_conflict' &&
      refusal.details?.reason === 'conversationHeldElsewhere' &&
      !owner
    ) {
      toast.error(cliConversationExitGuidance(source.agent, inThisTerminal))
      return
    }
    await reportCliChatResumeOwner(owner, openOwner, target)
    return
  }
  // The chat's agent refused to start while the terminal may still write the conversation.
  if (
    refusal?.code === 'agent_session_operation_invalid' &&
    refusal.details?.reason === 'conversationOpenInTerminal'
  ) {
    toast.error(cliConversationExitGuidance(source.agent, inThisTerminal))
    return
  }
  if (refusal?.code === 'agent_session_identity_required') {
    if (refusal.details?.reason === 'transcriptNotFound') {
      toast.error(
        translate(
          'components.native-chat.resumeInNewChat.notSavedYet',
          "{{agent}} hasn't saved this conversation yet. Try again after it replies.",
          values
        )
      )
      return
    }
    const failure = structuredLaunchFailure(error)
    if (failure) {
      toast.error(agentSessionWriteFailureText(failure, 'read-history'))
      return
    }
  }
  toast.error(
    translate(
      'components.native-chat.resumeInNewChat.resumeFailed',
      "{{agent}} couldn't continue in chat. Check this terminal and the host connection, then try again.",
      values
    )
  )
}
