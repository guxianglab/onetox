import type Database from '../../sqlite/sync-database'
import { JOURNAL_HISTORY_ITEMS_LIMIT } from './journal-history-items'

/** Turns a user item opened, directly or through a provider alias, in admission order. */
export function journalDomainHistoryOpeners(
  db: Database.Database,
  prefix: readonly [string, string],
  itemId: string
): string[] {
  const rows = db
    .prepare(`SELECT item_id FROM journal_items
    WHERE session_id=?1 AND epoch=?2 AND hidden=0 AND opener_item_id IN (
      SELECT ?3 UNION SELECT provider_item_id FROM journal_item_aliases
      WHERE session_id=?1 AND epoch=?2 AND item_id=?3)
    ORDER BY ordinal LIMIT ?4`)
    .all(...prefix, itemId, JOURNAL_HISTORY_ITEMS_LIMIT + 1)
  if (rows.length > JOURNAL_HISTORY_ITEMS_LIMIT) {
    throw new Error('history-workspace-too-large')
  }
  return rows.map((row) => String(row.item_id))
}
