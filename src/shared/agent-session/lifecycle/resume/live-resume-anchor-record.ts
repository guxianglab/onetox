import type { AgentStatusEntry } from '../../../agent-status/contracts/agent-status-types'

type AnchorStatus = Pick<AgentStatusEntry, 'state' | 'agentType' | 'providerSession' | 'worktreeId'>
import { isResumableTuiAgent, type SleepingAgentSessionRecord } from '../agent-session-resume'
import { agentProviderSessionsEqual } from './agent-provider-session-equality'
import { getAgentResumeArgv } from '../../../agent-launch/startup/agent-resume-argv'

/** Identify a completed pane’s own live resume anchor written at turn end, not a sleep capture.
 * No vendor/automatic-resume gate: this checks record identity, not hibernation eligibility. */
export function isLiveResumeAnchorForCompletedAgent(
  entry: AnchorStatus | undefined,
  record: SleepingAgentSessionRecord | undefined,
  worktreeId?: string
): record is SleepingAgentSessionRecord {
  if (
    entry?.state !== 'done' ||
    !isResumableTuiAgent(entry.agentType) ||
    !entry.providerSession ||
    record?.agent !== entry.agentType ||
    record.origin !== 'live'
  ) {
    return false
  }
  const agent = entry.agentType
  return Boolean(
    (!entry.worktreeId || entry.worktreeId === record.worktreeId) &&
    (!worktreeId || worktreeId === record.worktreeId) &&
    agentProviderSessionsEqual(agent, entry.providerSession, record.providerSession) &&
    getAgentResumeArgv(agent, record.providerSession)
  )
}

export function isCompletedPiCompatibleAgentWithLiveRecoveryRecord(
  _entry: AnchorStatus | undefined,
  record: SleepingAgentSessionRecord | undefined,
  _worktreeId?: string
): record is SleepingAgentSessionRecord {
  void record
  return false
}
