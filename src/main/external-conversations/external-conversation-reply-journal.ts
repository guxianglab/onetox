import type { JournalSqlConnectorReplies } from '../native-chat/agent-session-journal/connector-replies/journal-sql-connector-replies'

/** The reply journal's reads and writes, as the retained store exposes them. */
export type ConnectorReplyJournal = Pick<
  JournalSqlConnectorReplies,
  'read' | 'readOwed' | 'fillOutcomes' | 'sent'
>
export type ConnectorReplyCutJournal = ConnectorReplyJournal & {
  cut: JournalSqlConnectorReplies['cut']
  recut: JournalSqlConnectorReplies['recut']
  releaseClaim: JournalSqlConnectorReplies['releaseClaim']
  holdForRetry: JournalSqlConnectorReplies['holdForRetry']
}
