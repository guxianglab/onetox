import { JOURNAL_DOMAIN_PROFILE_TABLES } from './database/journal-domain-profile-columns'

// Maps, not objects: a table named like an Object member (`constructor`) must find nothing.
const SOURCE_COLUMNS = new Map(
  Object.entries({
    journal_sessions: 'session_id workspace_id epoch',
    journal_rows: 'session_id epoch seq ts row_json',
    journal_outcome_generations: 'generation session_id epoch',
    journal_outcome_epochs: 'session_id epoch generation format through_seq prefix_seq',
    journal_outcomes: 'generation seq field entry_key format ordinal value_json deleted',
    journal_repairs: 'session_id epoch content_from repaired_at',
    journal_imports: 'session_id epoch tip',
    journal_set_aside: 'session_id epoch tip',
    queued_messages:
      'session_id message_id position body_json fingerprint created_at host_instance state hold_reason returned_reason returned_rejection settled_at settled_by_op consumed_as carried_from queued_epoch queued_sequence options_json'
  })
)
/**
 * Shapes earlier builds left in the original that no later build reads, accepted with exactly these
 * columns; SQLite keeps a column or table after the code that created it stops.
 * - queued_messages.source_json: hourly builds of 2026-10-05/06 (#25078, dropped by #25888).
 * - queued_message_pauses: v1.4.219's Stop pauses (#23726); #24072 stopped creating it.
 */
const RETIRED_SOURCE_COLUMNS = new Map([['queued_messages', 'source_json']])
// Hosted-review tracking an enterprise build never ships: older (pre-trim) desktops kept these in
// the original store, and this build neither copies nor reads them, so their rows may stay behind.
const RETIRED_SOURCE_TABLES = new Map([
  ['queued_message_pauses', 'session_id reason epoch sequence recorded_at'],
  [
    'pr_chat_actions',
    'chat_id anchor_item_id anchor_revision forge_host owner repo number kind head_sha observed_at'
  ],
  [
    'pr_check_events',
    'id pr_key head_sha occurrence verdict completed_at observed_at is_current_head'
  ],
  ['pr_event_deliveries', 'chat_id event_id state item_id'],
  ['pr_pending_heads', 'pr_key head_sha first_seen_at moved_at expires_at'],
  [
    'pr_pending_actions',
    'chat_id anchor_item_id anchor_revision evidence_json finished_at resolve_deadline_at verify_deadline_at next_attempt_at attempts'
  ],
  ['pr_check_contexts', 'pr_key head_sha context last_state last_run_id pending_seen']
])
const PROFILE_COLUMNS = new Map(
  JOURNAL_DOMAIN_PROFILE_TABLES.map(({ name, columns }) => [name, new Set<string>(columns)])
)

/** A table only older builds created, whose rows no build reads. */
export function isRetiredSourceTable(table: string): boolean {
  return RETIRED_SOURCE_TABLES.has(table)
}

/** Every column of `table` is one some build wrote and this one accounts for; a retired table's exactly. */
export function legacySourceColumnsAccounted(table: string, present: readonly string[]): boolean {
  const retired = RETIRED_SOURCE_TABLES.get(table)?.split(' ')
  const source = SOURCE_COLUMNS.get(table)
  const columns =
    PROFILE_COLUMNS.get(table) ??
    (retired
      ? new Set(retired)
      : source
        ? new Set([...source.split(' '), ...(RETIRED_SOURCE_COLUMNS.get(table)?.split(' ') ?? [])])
        : undefined)
  return (
    !columns ||
    (present.every((name) => columns.has(name)) && (!retired || present.length === retired.length))
  )
}
