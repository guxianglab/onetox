import type { TeammateHomeBots } from '../records/agent-session-record-home-names'
// GitHub PR watches are deleted with the GitHub integration. The lifecycle surface below stays
// because record-store and chat-host files this bucket does not own still call it; every entry
// point is a no-op now.

import type { JournalWriterCommit } from '../../../native-chat/agent-session-journal/journal-writer-changes'
import type { AgentSessionJournal } from '../../../native-chat/agent-session-journal/journal-store'
import type { StructuredAgentSessionLogger } from '../../../native-chat/agent-session-wire/host/structured-agent-session-logger'

export type PRWatchRuntimeDeps = {
  stateDirectory: string
  legacySessionTabIds: readonly string[]
  teammateHomeBots: TeammateHomeBots
  hostId: string
  logger: StructuredAgentSessionLogger
  resolveWorkspace: (workspaceId: string) => Promise<unknown>
}

/** Idempotent start; nothing to watch anymore, so it resolves at once. */
export function startPRWatchRuntime(
  _deps: PRWatchRuntimeDeps,
  _options: { admit?: boolean } = {}
): Promise<void> {
  return Promise.resolve()
}

/** Every record-store opener's location: the store's maintenance pass then retries a failed watch start. */
export function withPRWatchRecovery<T extends object>(
  location: T
): T & { onMaintenanceTick: () => void } {
  return { ...location, onMaintenanceTick: resumePRWatchRuntime }
}

/** The journal's periodic maintenance pass retries an admitted start that failed; a no-op otherwise. */
export function resumePRWatchRuntime(): void {}

/** Before the journal database closes; the next start rebuilds from the saved tables. */
export function stopPRWatchRuntime(): void {}

export function observePRWatchCommittedRows(
  _sessionId: string,
  _journal: AgentSessionJournal,
  _rows: JournalWriterCommit | undefined
): void {}
