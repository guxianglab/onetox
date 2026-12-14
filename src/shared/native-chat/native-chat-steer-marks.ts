import type { AgentJournalProducerLinkage } from '../agent-session/journal/agent-session-journal-types'

/** What a person's steer shows under it: cut off by a Stop or a close before the agent read it. */
export type NativeChatSteerMarks = {
  /** A steer a Stop or a close cut off before the agent read it. */
  notAnswered?: 'stop' | 'close'
}

/** A structured row's journal producer linkage, and its steer marks. */
export type NativeChatJournalRowFields = AgentJournalProducerLinkage & NativeChatSteerMarks
