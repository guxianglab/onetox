// Open work still attached to a bot item: open/draft PRs, live workers, and active wait automations.
import { botItemLinksOnePerChain, isLiveBotItemWorker, type BotItemLinkView } from './bot-items'

export type BotItemOpenPullRequest = {
  ref: string
  number: number
  url: string
  state: 'open' | 'draft'
  title: string | null
}
export type BotItemOpenWorker = {
  ref: string
  latest: string | null
  title: string | null
  state: 'working' | 'unknown'
}
export type BotItemOpenAutomation = { ref: string; name: string | null }
/** An explicitly linked PR whose state this host cannot verify (no cache, no network): it still blocks a plain close. */
export type BotItemPendingPullRequest = { ref: string }
export type BotItemOpenWork = {
  pullRequests: BotItemOpenPullRequest[]
  pendingPullRequests: BotItemPendingPullRequest[]
  workers: BotItemOpenWorker[]
  automations: BotItemOpenAutomation[]
}

/** Derives open/draft PRs, live workers, and active waits from joined item links. */
export function botItemOpenWork(links: readonly BotItemLinkView[]): BotItemOpenWork {
  const pullRequests: BotItemOpenPullRequest[] = []
  const pendingPullRequests: BotItemPendingPullRequest[] = []
  const workers: BotItemOpenWorker[] = []
  const automations: BotItemOpenAutomation[] = []
  const seenPrs = new Set<string>()
  const seenPendingPrs = new Set<string>()
  const seenWaits = new Set<string>()
  const addPr = (pr: Extract<BotItemLinkView, { kind: 'pr' }>['pr']): void => {
    if (!pr?.shown || (pr.state !== 'open' && pr.state !== 'draft')) {
      return
    }
    const key = pr.ref.toLowerCase()
    if (!seenPrs.has(key)) {
      seenPrs.add(key)
      pullRequests.push({
        ref: pr.ref,
        number: pr.number,
        url: pr.url,
        state: pr.state,
        title: pr.title ?? null
      })
    }
  }
  // Fail closed: a directly linked PR whose state is unknown stays pending verification rather
  // than reading as settled, so a plain close cannot drop a PR this host never checked.
  const addPendingPr = (ref: string): void => {
    const key = ref.toLowerCase()
    if (!seenPendingPrs.has(key) && !seenPrs.has(key)) {
      seenPendingPrs.add(key)
      pendingPullRequests.push({ ref })
    }
  }
  for (const link of botItemLinksOnePerChain(links)) {
    if (link.kind === 'dispatch') {
      if (isLiveBotItemWorker(link.state)) {
        const state = link.state === 'unknown' ? 'unknown' : 'working'
        workers.push({ ref: link.ref, latest: link.latest, title: link.title, state })
      }
      addPr(link.pr)
    } else if (link.kind === 'pr') {
      if (link.pr?.shown) {
        addPr(link.pr)
      } else {
        addPendingPr(link.ref)
      }
    } else if (link.kind === 'automation' && link.active && !seenWaits.has(link.ref)) {
      seenWaits.add(link.ref)
      automations.push({ ref: link.ref, name: link.name })
    }
  }
  return { pullRequests, pendingPullRequests, workers, automations }
}

export const hasBotItemOpenWork = (w: BotItemOpenWork): boolean =>
  w.pullRequests.length > 0 ||
  w.pendingPullRequests.length > 0 ||
  w.workers.length > 0 ||
  w.automations.length > 0
