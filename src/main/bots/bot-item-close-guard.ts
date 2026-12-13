// Guards bot item closes against dropping open PRs, live workers, or active waits.
// Enterprise hard-slim build: there is no live PR network lookup; the guard decides from the
// cached link state, so a cached open/draft PR still blocks the close (fail closed) and no
// request ever reaches a fixed GitHub host. A directly linked PR whose state cannot be
// verified (no cache and no refresh result) stays pending verification and blocks a plain
// close the same way; `--force` closes with a reason remain the deliberate way past it.
import type { BotItemLinkView, BotItemPullRequest } from '../../shared/bots/bot-items'
import {
  botItemOpenWork,
  hasBotItemOpenWork,
  type BotItemOpenWork
} from '../../shared/bots/bot-item-open-work'
import { BotItemError } from './bot-item-error'
import {
  disposePrRefreshPool,
  runCoalescedPrRefresh,
  type LivePrCheckResult,
  type LivePrRefresher
} from './bot-item-pr-refresh-pool'
import type { BotItemRecord } from './bot-items-schema'

export { disposePrRefreshPool, type LivePrCheckResult, type LivePrRefresher }

const PR_MAX_REFRESHES = 10

const isOpenPr = (pr: BotItemPullRequest | null): boolean =>
  Boolean(pr?.shown && (pr.state === 'open' || pr.state === 'draft'))

const linkPrRef = (link: BotItemLinkView): string | null =>
  link.kind === 'pr' ? link.ref : link.kind === 'dispatch' && link.pr?.shown ? link.pr.ref : null

/** Refreshes non-terminal or uncached linked PRs once (coalesced across concurrent callers), then derives open work. */
export async function inspectBotItemCloseGuard(
  viewLinks: readonly BotItemLinkView[],
  refreshPr: LivePrRefresher,
  now: () => number = Date.now,
  signal?: AbortSignal
): Promise<{ freshLinks: BotItemLinkView[]; openWork: BotItemOpenWork }> {
  if (signal?.aborted) {
    return { freshLinks: [...viewLinks], openWork: botItemOpenWork(viewLinks) }
  }
  const seen = new Set<string>()
  const candidates: string[] = []
  for (const link of viewLinks) {
    const ref = linkPrRef(link)
    const needsCheck =
      link.kind === 'pr'
        ? !link.pr || isOpenPr(link.pr)
        : link.kind === 'dispatch' && isOpenPr(link.pr)
    if (needsCheck && ref && !seen.has(ref.toLowerCase()) && candidates.length < PR_MAX_REFRESHES) {
      seen.add(ref.toLowerCase())
      candidates.push(ref)
    }
  }
  const refreshedByRef = new Map(
    await Promise.all(
      candidates.map(
        async (ref) =>
          [ref.toLowerCase(), await runCoalescedPrRefresh(refreshPr, ref, signal)] as const
      )
    )
  )
  const checkedAt = now()
  const freshLinks = viewLinks.map((link): BotItemLinkView => {
    const ref = linkPrRef(link)
    const r = ref ? refreshedByRef.get(ref.toLowerCase()) : undefined
    if (!r || !ref || (link.kind !== 'pr' && link.kind !== 'dispatch')) {
      return link
    }
    const pr: BotItemPullRequest = link.pr?.shown
      ? { ...link.pr, title: r.title ?? link.pr.title ?? null, state: r.state, checkedAt }
      : {
          shown: true,
          ref,
          number: r.number,
          url: r.url,
          checks: null,
          review: null,
          title: r.title,
          state: r.state,
          checkedAt
        }
    return { ...link, pr }
  })
  return { freshLinks, openWork: botItemOpenWork(freshLinks) }
}

export function assertBotItemCloseAllowed(
  item: Pick<BotItemRecord, 'number'>,
  to: 'done' | 'canceled',
  openWork: BotItemOpenWork
): void {
  if (!hasBotItemOpenWork(openWork)) {
    return
  }
  const blockers = [
    ...openWork.pendingPullRequests.map(
      (pr) => `- Unverified PR link: ${pr.ref} (state unknown; not cached or refreshed)`
    ),
    ...openWork.pullRequests.map((pr) => `- Open PR: ${pr.ref} (${pr.state}) ${pr.url}`),
    ...openWork.workers.map(
      (w) =>
        `- Live worker: dispatch:${w.latest ?? w.ref} (${w.title ? `${w.title} · ${w.state}` : w.state})`
    ),
    ...openWork.automations.map(
      (a) => `- Active wait: automation:${a.ref}${a.name ? ` (${a.name})` : ''}`
    )
  ]
  const guidance =
    to === 'done'
      ? "Wait for this work to finish, or pass `--force --reason '...'` if closing anyway is intentional (for example, a review-only audit on someone else's open PR)."
      : "Finish or stop this work first, or pass `--force` with `--reason '...'` if dropping it is intentional."
  throw new BotItemError(
    'item_has_open_work',
    [`Item ${item.number} still has open work attached:`, ...blockers, guidance].join('\n'),
    { openWork }
  )
}
