import type {
  AgentSessionAccountKind,
  AgentSessionUnavailable
} from '../../../../../shared/agent-session/failures/agent-session-availability'
import type {
  AgentJournalRenderItem,
  AgentJournalSubmission
} from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import {
  readAgentSessionFailureFact,
  type AgentSessionFailureFact
} from '../../../../../shared/agent-session/failures/agent-session-failure'
import { agentSessionLatestFailureLine } from '../../../../../shared/agent-session/failures/agent-session-visible-failures'

type Submission = Pick<AgentJournalSubmission, 'dispatchState' | 'rejection' | 'submittedSequence'>

/** The chat's current failure: the newer of its latest unresolved failure line and its latest
 *  send, when that send was refused. A send that went through after the line, or a successful turn
 *  after either, leaves none. */
function currentFailure(
  items: readonly AgentJournalRenderItem[],
  submissions: readonly Submission[]
): AgentSessionFailureFact | undefined {
  const latest = submissions.at(-1)
  // Older hosts don't say where a send sits; it is then taken as the newest thing that happened.
  const sentAt = latest ? (latest.submittedSequence ?? Number.POSITIVE_INFINITY) : null
  const lastItemSequence = items.at(-1)?.sequence ?? Number.NEGATIVE_INFINITY
  if (latest && sentAt !== null && sentAt > lastItemSequence) {
    return latest.dispatchState === 'rejected'
      ? readAgentSessionFailureFact(latest.rejection)
      : undefined
  }
  const { line, resolvedAt } = agentSessionLatestFailureLine(items)
  if (
    latest &&
    sentAt !== null &&
    sentAt > resolvedAt &&
    sentAt > (line?.sequence ?? Number.NEGATIVE_INFINITY)
  ) {
    return latest.dispatchState === 'rejected'
      ? readAgentSessionFailureFact(latest.rejection)
      : undefined
  }
  return line?.fact
}

/** Which account a chat's sign-in is for: the host's verdict or the failed launch, else the chat's
 *  current failure, else the bot kickoff's refusal. A failure that no longer stands names none. */
export function nativeChatSignInAccount(input: {
  unavailable: AgentSessionUnavailable | null | undefined
  launchDetails: unknown
  items: readonly AgentJournalRenderItem[]
  submissions: readonly Submission[] | undefined
  kickoff?: { account?: AgentSessionAccountKind } | null
}): AgentSessionAccountKind | undefined {
  if (input.unavailable?.reason === 'notSignedIn' && input.unavailable.account !== undefined) {
    return input.unavailable.account
  }
  const details = input.launchDetails
  const launchAccount =
    typeof details === 'object' && details !== null && 'account' in details
      ? accountKind(details.account)
      : undefined
  if (launchAccount !== undefined) {
    return launchAccount
  }
  const current = currentFailure(input.items, input.submissions ?? [])
  return (current?.kind === 'notSignedIn' ? current.account : undefined) ?? input.kickoff?.account
}

function accountKind(value: unknown): AgentSessionAccountKind | undefined {
  return value === 'managed' || value === 'system' ? value : undefined
}
