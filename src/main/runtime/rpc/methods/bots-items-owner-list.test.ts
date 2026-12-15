import { afterEach, expect, it } from 'vitest'
import type { Bot } from '../../../../shared/bot-types'
import type { BotItem } from '../../../../shared/bots/bot-items'
import { botItemActorName } from '../../../../shared/bots/bot-item-actor-name'
import type { BotItemBotActor } from '../../../bots/bot-items-input'
import { botItemChangeMail } from '../../../bots/bot-items-mail-text'
import type { BotItemRecord } from '../../../bots/bot-items-schema'
import { BotItemsStore } from '../../../bots/bot-items-store'
import { botItemListScope, botItemsOfPeople } from '../../../bots/bot-item-access'
import { makeTestBot } from '../../../bots/bot.test-fixture'
import type { RpcContext } from '../core'
import { BOT_ITEMS_OWNER_METHODS } from './bots-items-owner-methods'
import { itemsSeenOf, itemsViewerOf, markItemsSeen, ownerActor } from './bots-items-owner-person'

const AGENT: BotItemBotActor = { kind: 'bot', botId: 'bot-1', chatId: 'chat-1' }
const share = (accountId: string, name: string, email: string) =>
  ({ kind: 'account', shareId: `s-${accountId}`, accountId, name, email, addedAt: 1 }) as const
const BOT: Bot = makeTestBot({
  id: 'bot-1',
  shares: [
    share('acct-a', 'Alice Park', 'a@example.com'),
    share('acct-d', 'Dana Reyes', 'd@example.com'),
    share('acct-dana', 'Dana Park', 'dana@example.com'),
    share('acct-quinn', '   ', 'quinn@example.com')
  ]
})

const stores: BotItemsStore[] = []
afterEach(() => stores.splice(0).forEach((store) => store.dispose()))

function seeded(): BotItemsStore {
  const store = BotItemsStore.open(':memory:')
  stores.push(store)
  const add = (title: string, actsForAccount: string | null): string =>
    store.add(
      {
        ownerBotId: 'bot-1',
        chatId: 'chat-1',
        source: { kind: 'home', title: null },
        actsForAccounts: actsForAccount === null ? null : [actsForAccount],
        title,
        status: 'working',
        links: []
      },
      AGENT
    ).uid
  add('Mine', null)
  add('Alice open', 'acct-a')
  store.set(add('Alice closed', 'acct-a'), { status: 'done', note: 'Shipped' }, AGENT)
  return store
}

async function list(
  store: BotItemsStore,
  person?: string | null
): Promise<{ items: BotItem[]; counts: Record<string, number> }> {
  const method = BOT_ITEMS_OWNER_METHODS.find((entry) => entry.name === 'bots.items.owner.list')!
  const context = {
    runtime: {
      bots: { assertEnabled: () => {}, list: () => [BOT] },
      botItems: {
        store: () => store,
        views: async (records: readonly BotItemRecord[]) =>
          records.map((record) => ({ uid: record.uid, title: record.title, status: record.status }))
      }
    }
  }
  const params = method.params.parse({
    botId: 'bot-1',
    ...(person !== undefined ? { person } : {})
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only these context parts
  const rpcContext = context as unknown as RpcContext
  return await method.handler(params, rpcContext)
}

const rows = (read: { items: BotItem[] }): string[] =>
  read.items.map((item) =>
    item.people ? `${item.title} · ${item.people.map((p) => p.name).join(', ')}` : item.title
  )

it("lists the owner's own items alone, counts included", async () => {
  const read = await list(seeded(), null)
  expect(rows(read)).toEqual(['Mine'])
  expect(read.counts).toEqual({ working: 1 })
})

it("lists everyone's, each teammate's item naming them and the owner's unmarked", async () => {
  const read = await list(seeded())
  expect(rows(read).toSorted()).toEqual([
    'Alice closed · Alice Park',
    'Alice open · Alice Park',
    'Mine'
  ])
  expect(read.counts).toEqual({ working: 2, done: 1 })
})

it("lists a picked teammate's items alone, and none for one with no items", async () => {
  const store = seeded()
  const alice = await list(store, 'acct-a')
  expect(rows(alice).toSorted()).toEqual(['Alice closed · Alice Park', 'Alice open · Alice Park'])
  expect(alice.counts).toEqual({ working: 1, done: 1 })
  expect(await list(store, 'acct-d')).toMatchObject({ items: [], counts: {} })
})

it('counts old Needs you for each person and keeps snooze deadlines within their scope', async () => {
  const store = seeded()
  const now = 1_800_000_000_000
  const day = 86_400_000
  const ask = (title: string, accounts: string[] | null) => {
    const { uid } = store.add(
      {
        ownerBotId: 'bot-1',
        chatId: 'chat-1',
        source: { kind: 'home', title: null },
        actsForAccounts: accounts,
        title,
        status: 'working',
        links: []
      },
      AGENT,
      now - 7 * day
    )
    const { eventId } = store.set(
      uid,
      { status: 'needs_you', comment: 'Which one?' },
      AGENT,
      now - 6 * day
    )
    return { uid, othersLastEventId: eventId! }
  }
  const mine = ask('Mine to answer', null)
  const alice = ask('Alice to answer', ['acct-a'])
  const snoozed = ask('Alice to answer later', ['acct-a'])
  store.ownerSnooze({ items: [snoozed], until: now + day }, { kind: 'owner' }, now - day)
  const owner = botItemListScope(botItemsOfPeople(null))
  const teammate = botItemListScope(botItemsOfPeople(['acct-a']))
  const ids = [BOT.id]
  const badge = store.needsYou(ids, now, undefined, owner)
  expect(badge).toEqual({
    counts: { [BOT.id]: 1 },
    othersLast: { [BOT.id]: mine.othersLastEventId },
    at: now
  })
  expect((await list(store, null)).counts.needs_you).toBe(badge.counts[BOT.id])
  expect(store.needsYou(ids, now, undefined, teammate)).toEqual({
    counts: { [BOT.id]: 1 },
    othersLast: { [BOT.id]: alice.othersLastEventId },
    staleInMs: day,
    at: now
  })
  expect(store.needsYou(ids, now, undefined, {}).counts).toEqual({ [BOT.id]: 2 })
  expect(store.needsYou(ids, now, { [BOT.id]: 5 }, teammate)).toEqual({
    counts: {},
    othersLast: {},
    staleInMs: day,
    at: now
  })
})

it("writes the owner's own panel actions as the owner, naming no teammate", () => {
  const runtime = { bots: { assertEnabled: () => {} } }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ownerActor reads only the caller, scope, device and assertEnabled
  const owner = { runtime } as unknown as RpcContext
  expect(ownerActor(owner)).toEqual({ kind: 'owner' })
  expect(ownerActor({ ...owner, pairedDeviceId: 'phone' })).toEqual({
    kind: 'owner',
    device: 'phone'
  })
})

it('attributes teammate writes in ownerActor, Activity, and mail while keeping the host owner as You / Your owner', () => {
  const makeCtx = (accountId: string, extra: Partial<RpcContext> = {}): RpcContext =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ownerActor reads only caller, callerScope, clientKind, deviceSelf, pairedDeviceId, and these runtime hooks
    ({
      caller: { kind: 'desktop' },
      callerScope: { kind: 'bot-share', botId: 'bot-1', accountId },
      runtime: {
        bots: { assertEnabled: () => {}, list: () => [BOT] }
      },
      ...extra
    }) as unknown as RpcContext

  const danaActor = ownerActor(makeCtx('acct-dana'))
  expect(danaActor).toEqual({
    kind: 'owner',
    person: { accountId: 'acct-dana', name: 'Dana Park' }
  })
  // bot-share keeps the share's authoritative name; owner-view omits person.
  expect(
    ownerActor(
      makeCtx('acct-d', {
        callerScope: {
          kind: 'bot-share',
          botId: 'bot-1',
          accountId: 'acct-d',
          viewedBy: 'owner'
        }
      })
    )
  ).toEqual({ kind: 'owner' })

  // End-to-end store -> Activity + mail attribution for a teammate vs the host owner.
  const store = BotItemsStore.open(':memory:')
  stores.push(store)
  const { uid } = store.add(
    {
      ownerBotId: 'bot-1',
      chatId: 'chat-1',
      source: { kind: 'home', title: null },
      title: 'Release checklist',
      status: 'working',
      links: []
    },
    AGENT
  )
  store.ownerComment(uid, 'Please hold the deploy.', danaActor)
  const [danaMail] = store.owedMail(0).mails
  const renderedDanaMail = botItemChangeMail(danaMail!.changes)
  expect(renderedDanaMail?.subject).toBe('Dana Park commented (item 1 "Release checklist")')
  expect(renderedDanaMail?.subject).not.toContain("Your owner's teammate")
  expect(renderedDanaMail?.body).toContain('Dana Park changed item 1 "Release checklist":')
  store.markMailSent(danaMail!.changes.map(({ event }) => event.id))

  store.ownerComment(uid, 'Proceed now.', { kind: 'owner' })
  const [samMail] = store.owedMail(0).mails
  const renderedSamMail = botItemChangeMail(samMail!.changes)
  expect(renderedSamMail?.subject).toBe('Your owner commented (item 1 "Release checklist")')

  const t = (_key: string, fallback: string) => fallback
  const item: BotItem = {
    uid,
    number: 1,
    owner: { botId: 'bot-1', name: 'Helper' },
    title: 'Release checklist',
    description: null,
    doneMeans: null,
    status: 'working',
    chat: { id: 'chat-1', kind: 'home', title: null },
    madeBy: null,
    question: null,
    closeNote: null,
    wait: null,
    links: [],
    version: 1,
    lastEventId: 'e3',
    othersLastEventId: 'e3',
    snoozedUntil: null,
    lastActivityAt: 1_000,
    createdAt: 1_000,
    updatedAt: 1_000,
    closedAt: null
  }
  const events = store.events(uid, 0, 10)
  const danaEvent = {
    id: 'e2',
    kind: 'commented' as const,
    actor: events[1]!.actor,
    data: events[1]!.data,
    at: events[1]!.createdAt
  }
  const samEvent = {
    id: 'e3',
    kind: 'commented' as const,
    actor: events[2]!.actor,
    data: events[2]!.data,
    at: events[2]!.createdAt
  }
  expect(botItemActorName(danaEvent, item, t, undefined, 'acct-sam')).toBe('Dana Park')
  expect(botItemActorName(danaEvent, item, t, undefined, 'acct-dana')).toBe('You')
  expect(botItemActorName(samEvent, item, t, undefined, 'acct-sam')).toBe('You')
})

it('excludes a teammate own comments from unread while keeping them unread for the host owner', () => {
  const shareCtx = (accountId: string): RpcContext =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ownerActor/itemsViewerOf read only caller/callerScope
    ({
      caller: { kind: 'desktop' },
      callerScope: { kind: 'bot-share', botId: 'bot-1', accountId },
      runtime: {
        bots: { assertEnabled: () => {}, list: () => [BOT] }
      }
    }) as unknown as RpcContext
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: itemsViewerOf reads only caller/callerScope
  const hostOwnerCtx = { caller: { kind: 'desktop' }, runtime: {} } as unknown as RpcContext

  const store = BotItemsStore.open(':memory:')
  stores.push(store)
  const addItem = (title: string) =>
    store.add(
      {
        ownerBotId: 'bot-1',
        chatId: 'chat-1',
        source: { kind: 'home', title: null },
        title,
        status: 'working',
        links: []
      },
      AGENT
    )

  // Teammate Dana comments from her share.
  const sharedItem = addItem('Release checklist')
  const danaCtx = shareCtx('acct-dana')
  const otherCtx = shareCtx('acct-d')
  const danaComment = store.ownerComment(sharedItem.uid, 'Hold deploy.', ownerActor(danaCtx))
  expect(itemsViewerOf(danaCtx)).toBe('acct-dana')
  expect(
    store.viewRows([sharedItem.uid], false, itemsViewerOf(danaCtx)).othersLast[sharedItem.uid]
  ).toBe(sharedItem.eventId)
  expect(
    store.viewRows([sharedItem.uid], false, itemsViewerOf(hostOwnerCtx)).othersLast[sharedItem.uid]
  ).toBe(danaComment.eventId)
  expect(
    store.viewRows([sharedItem.uid], false, itemsViewerOf(otherCtx)).othersLast[sharedItem.uid]
  ).toBe(danaComment.eventId)
})

it('keeps the host owner unread intact when a teammate opens Items', async () => {
  let savedBot: Bot = { ...BOT, itemsSeen: 1 }
  const botsPort = {
    assertEnabled: () => {},
    list: () => [savedBot],
    update: async (_id: string, patch: (bot: Bot) => Partial<Bot>) => {
      savedBot = { ...savedBot, ...patch(savedBot) }
      return savedBot
    }
  }
  const shareCtx = (accountId: string): RpcContext =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ownerActor/itemsSeenOf/markItemsSeen read only caller, callerScope and runtime.bots
    ({
      caller: { kind: 'desktop' },
      callerScope: { kind: 'bot-share', botId: 'bot-1', accountId },
      runtime: { bots: botsPort }
    }) as unknown as RpcContext
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: itemsSeenOf/markItemsSeen read only caller/callerScope and runtime.bots
  const hostOwnerCtx = {
    caller: { kind: 'desktop' },
    runtime: { bots: botsPort }
  } as unknown as RpcContext

  const store = BotItemsStore.open(':memory:')
  stores.push(store)
  const created = store.add(
    {
      ownerBotId: 'bot-1',
      chatId: 'chat-1',
      source: { kind: 'home', title: null },
      title: 'Release checklist',
      status: 'working',
      links: []
    },
    AGENT
  )
  const danaCtx = shareCtx('acct-dana')
  const comment = store.ownerComment(created.uid, 'Hold deploy.', ownerActor(danaCtx))

  // Teammate Dana opens Items: writes her own cursor without advancing the host owner's cursor.
  await markItemsSeen(danaCtx, BOT.id, comment.eventId!)
  expect(itemsSeenOf(danaCtx, savedBot)).toBe(comment.eventId)
  expect(itemsSeenOf(hostOwnerCtx, savedBot)).toBe(1)
  expect(
    store.viewRows([created.uid], false, itemsViewerOf(hostOwnerCtx)).othersLast[created.uid]
  ).toBeGreaterThan(itemsSeenOf(hostOwnerCtx, savedBot))

  // The host owner opening Items advances the owner's cursor without changing Dana's.
  await markItemsSeen(hostOwnerCtx, BOT.id, comment.eventId!)
  expect(itemsSeenOf(hostOwnerCtx, savedBot)).toBe(comment.eventId)
  expect(savedBot.itemsSeenBy?.['acct-dana']).toBe(comment.eventId)
})

it('keeps the teammate accountId as viewer with a fallback name when the share row has a blank display name', () => {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: ownerActor/itemsViewerOf read only caller, callerScope
  const blankNameCtx = {
    caller: { kind: 'desktop' },
    callerScope: { kind: 'bot-share', botId: 'bot-1', accountId: 'acct-quinn' },
    runtime: {
      bots: { assertEnabled: () => {}, list: () => [BOT] }
    }
  } as unknown as RpcContext

  expect(itemsViewerOf(blankNameCtx)).toBe('acct-quinn')
  expect(ownerActor(blankNameCtx)).toEqual({
    kind: 'owner',
    person: { accountId: 'acct-quinn', name: 'Teammate' }
  })
})
