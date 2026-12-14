// Types and helpers for persistent bot PR watches in bot-items.sqlite: records, caps and subjects.
import { parseGitHubPrRefOrLink } from '../../shared/bots/bot-items'

export const PR_WATCH_MAX_CI_CONFLICT_CYCLES = 3
export const PR_WATCH_MAX_COMMENT_ONLY_WAKES = 10
export const PR_WATCH_INACTIVITY_CUTOFF_MS = 3 * 24 * 60 * 60 * 1000
export const PR_WATCH_DRAFT_RETRY_COOLDOWN_MS = 5 * 60 * 1000
export const SHARED_PR_EVENTS = [
  'ci_failed',
  'pr_merged',
  'pr_closed',
  'pr_pushed',
  'pr_ready',
  'review',
  'review_comment',
  'comment'
] as const
export const STATE_PR_EVENTS = ['ci_passed', 'pr_conflicted'] as const

export type BotPrWatchEventKind =
  | (typeof SHARED_PR_EVENTS)[number]
  | (typeof STATE_PR_EVENTS)[number]
export type BotPrWatchSafetyPause = 'ci_conflict_cap' | 'comment_cap' | 'human_takeover'
/** Null = active; `'merged'|'closed'` = terminal tombstone; `'item_closed'` = closed item pause. */
export type BotPrWatchPauseReason =
  | BotPrWatchSafetyPause
  | 'manual_stop'
  | 'item_closed'
  | 'merged'
  | 'closed'

export type BotPrWatchRecord = {
  botId: string
  prSubject: string
  itemUid: string
  chatId: string
  pausedReason: BotPrWatchPauseReason | null
  ciCycles: number
  commentWakes: number
  headSha: string | null
  awaitingPush: boolean
  draft: boolean | null
  draftCheckedAt: number | null
  ownerEventId: number
  scannedEventId: number
  humanAt: number
  lastEventAt: number
  lastKey: string | null
  createdAt: number
  updatedAt: number
}
export type BotPrWatchPatch = Partial<Omit<BotPrWatchRecord, 'botId' | 'prSubject' | 'createdAt'>>

export const isWatchActive = (w: Pick<BotPrWatchRecord, 'pausedReason'>) => w.pausedReason === null
export const isWatchTerminal = (w: Pick<BotPrWatchRecord, 'pausedReason'>) =>
  w.pausedReason === 'merged' || w.pausedReason === 'closed'
export const isSafetyPause = (r: BotPrWatchPauseReason | null): r is BotPrWatchSafetyPause =>
  r === 'ci_conflict_cap' || r === 'comment_cap' || r === 'human_takeover'

export function normalizePrWatchSubject(raw: string): string | null {
  return parseGitHubPrRefOrLink(raw)?.toLowerCase() ?? null
}
