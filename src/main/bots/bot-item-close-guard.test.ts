// Review round 2: a directly linked PR with no cached state used to leave the close guard's
// openWork empty, so a plain close walked past the PR. The production join feeds the guard, so
// these tests cover the real join -> guard -> plain-close path (fail closed, `--force` aside).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { BotItemLinkRecord } from './bot-items-schema'
import { BotItemLinkJoin } from './bot-items-link-join'
import { assertBotItemCloseAllowed, inspectBotItemCloseGuard } from './bot-item-close-guard'
import type { BotWorkRuntime } from './bot-work-runtime'
import { botItemOpenWork } from '../../shared/bots/bot-item-open-work'

let db: OrchestrationDb

beforeEach(() => {
  db = new OrchestrationDb(':memory:')
})

afterEach(() => db.close())

function newJoin(): BotItemLinkJoin {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: PR-only reads never touch the work runtime.
  const runtime = {
    getOrchestrationDb: () => db,
    getOrchestrationFleetAgentStatusSnapshot: () => []
  } as unknown as BotWorkRuntime
  return new BotItemLinkJoin(runtime, () => ({ pr: {}, issue: {} }))
}

/** The enterprise runtime's PR refresher: no network lookup answers the guard. */
const noLivePrRefresh = () => Promise.resolve(null)

async function joinedLinks(links: readonly BotItemLinkRecord[]) {
  const join = newJoin()
  const views = await join.readCloseGuardLinkViews(links)
  return inspectBotItemCloseGuard(views, noLivePrRefresh)
}

const prLink = (ref: string): BotItemLinkRecord => ({
  itemUid: 'item-1',
  kind: 'pr',
  ref,
  addedEvent: 1
})

describe('the bot item close guard over the production join', () => {
  it('blocks a plain close while a standalone PR link has no verifiable state', async () => {
    const { openWork } = await joinedLinks([prLink('guxianglab/onetox#12')])
    expect(openWork.pendingPullRequests).toEqual([{ ref: 'guxianglab/onetox#12' }])
    expect(() => assertBotItemCloseAllowed({ number: 7 }, 'done', openWork)).toThrowError(
      /guxianglab\/onetox#12/
    )
    try {
      assertBotItemCloseAllowed({ number: 7 }, 'done', openWork)
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined
      expect(code).toBe('item_has_open_work')
    }
  })

  it('blocks a plain close for a recognizable PR URL kept as a plain link', async () => {
    const { openWork } = await joinedLinks([
      {
        itemUid: 'item-1',
        kind: 'url',
        ref: 'https://github.com/guxianglab/onetox/pull/12',
        addedEvent: 2
      }
    ])
    expect(openWork.pendingPullRequests).toEqual([{ ref: 'guxianglab/onetox#12' }])
    expect(() => assertBotItemCloseAllowed({ number: 7 }, 'canceled', openWork)).toThrowError(
      /guxianglab\/onetox#12/
    )
  })

  it('keeps blocking a cached open PR and names it in the refusal', async () => {
    const openWork = botItemOpenWork([
      {
        kind: 'pr',
        ref: 'guxianglab/onetox#12',
        pr: {
          shown: true,
          ref: 'guxianglab/onetox#12',
          number: 12,
          url: 'https://github.com/guxianglab/onetox/pull/12',
          state: 'open',
          checks: null,
          review: null,
          title: null,
          checkedAt: null
        }
      }
    ])
    expect(openWork.pullRequests).toHaveLength(1)
    expect(() => assertBotItemCloseAllowed({ number: 7 }, 'done', openWork)).toThrowError(
      /Open PR: guxianglab\/onetox#12 \(open\)/
    )
  })

  it('lets a plain close pass once a refresh proves the linked PR merged or closed', async () => {
    const join = newJoin()
    const views = await join.readCloseGuardLinkViews([prLink('guxianglab/onetox#12')])
    const { openWork } = await inspectBotItemCloseGuard(views, async (ref) => ({
      ref,
      number: 12,
      url: 'https://github.com/guxianglab/onetox/pull/12',
      state: 'merged',
      title: null
    }))
    expect(openWork.pendingPullRequests).toEqual([])
    expect(openWork.pullRequests).toEqual([])
    expect(() => assertBotItemCloseAllowed({ number: 7 }, 'done', openWork)).not.toThrow()
  })

  it('still derives pending PRs on the aborted-signal read, so a raced close never slips through', async () => {
    const join = newJoin()
    const views = await join.readCloseGuardLinkViews([prLink('guxianglab/onetox#12')])
    const controller = new AbortController()
    controller.abort()
    const { openWork } = await inspectBotItemCloseGuard(
      views,
      noLivePrRefresh,
      Date.now,
      controller.signal
    )
    expect(openWork.pendingPullRequests).toEqual([{ ref: 'guxianglab/onetox#12' }])
    expect(() => assertBotItemCloseAllowed({ number: 7 }, 'done', openWork)).toThrowError(
      /guxianglab\/onetox#12/
    )
  })
})
