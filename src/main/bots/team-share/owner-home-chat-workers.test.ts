// Every chat a person creates in an agent's Home is stamped, as it is created, with whom it acts
// for; so a worker it starts lands in that person's tabs. The owner's own: a New chat, a fork, a
// launch (the shortcut, a menu, a Quick Command, the CLI). A teammate's: theirs.
import { randomUUID } from 'node:crypto'
import { afterEach, expect, it } from 'vitest'
import { agentSessionLeaseFixture } from '../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { structuredAgentSessionCreateFingerprint } from '../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import { computeAgentSessionPayloadFingerprint } from '../../../shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
import { OWNER_ACTS_FOR } from '../../../shared/bots/bot-acts-for'
import { readBotConversationActsFor } from '../bot-conversation-acts-for'
import { seedFinishedTurn } from './seed-finished-turn.test-support'
import { sessionCreator, startWorker } from './home-worker-start.test-support'
import { createChatAs } from './teammate-chat-create.test-support'
import { C, O, rig, settleTeammateRig, stubUserData, TEAMMATE } from './teammate-tabs.test-support'

afterEach(settleTeammateRig)

type Rig = Awaited<ReturnType<typeof rig>>

/** The owner's fork of C, through the create handler as his window's Fork and /btw send it. */
async function ownerFork(r: Rig): Promise<string> {
  stubUserData()
  const throughItemId = await seedFinishedTurn(r, C)
  r.host.deps.adapter.copyConversation = async () => ({ sessionId: 'provider-copy' })
  const sessionId = randomUUID()
  const worktree = `id:${r.workspace}`
  const forkFrom = { sessionId: C, throughItemId }
  await r.call('owner-desk', 'agentSession.create', {
    envelope: {
      sessionId,
      clientOperationId: `${Date.now()}-${randomUUID().replaceAll('-', '')}`,
      expectedRuntimeFence: null,
      payloadFingerprint: structuredAgentSessionCreateFingerprint({
        sessionId,
        worktree,
        agent: 'opencode2',
        forkFrom
      })
    },
    worktree,
    agent: 'opencode2',
    forkFrom
  })
  return sessionId
}

/** The owner's chat launch, as the new-agent shortcut, a menu, a Quick Command and the CLI send it. */
async function ownerLaunch(r: Rig): Promise<string> {
  stubUserData()
  const before = new Set(await r.hostChats())
  await r.send('owner-desk', 'agent.launch', {
    agent: 'opencode',
    target: { kind: 'existing', worktree: `id:${r.workspace}` },
    surface: 'chat',
    operationId: `${Date.now()}-${randomUUID().replaceAll('-', '')}`
  })
  const launched = (await r.hostChats()).filter((id) => !before.has(id))
  expect(launched).toHaveLength(1)
  return launched[0]!
}

it('lands the workers of every chat the owner creates in his shared agent’s Home in his tabs', async () => {
  const r = await rig({
    chats: {
      // The fork's source, as a finished opencode2 chat (its provider names the fork agent's kind,
      // its released lease with death evidence proves the imported session settled).
      [C]: {
        provider: 'opencode2',
        accountHome: { kind: 'opencode', locator: { kind: 'unmanaged' } },
        providerHandleChain: [
          {
            linkId: 'link-c-source',
            origin: 'created',
            mintedAtFence: 7,
            observedAt: 1_000,
            handle: { transport: 'acp', agent: 'opencode2', nativeId: 'provider-copy-source' }
          }
        ],
        lease: agentSessionLeaseFixture({
          sessionId: C,
          ownerProcess: null,
          reservedSpawnToken: null,
          claimStatus: 'released',
          deathEvidence: {
            kind: 'exit-observed',
            detail: 'imported session ended',
            observedAt: 2_000
          }
        }),
        location: {
          executionHostId: 'local',
          wslDistro: null,
          workspaceId: '',
          workspaceKind: 'folder'
        }
      }
    }
  })
  await r.reveal('owner-desk', O)
  const created = await r.create('owner-desk')
  const forked = await ownerFork(r)
  const launched = await ownerLaunch(r)

  for (const chat of [created, forked, launched]) {
    expect(readBotConversationActsFor(r.runtime, chat)?.actsFor, chat).toEqual([...OWNER_ACTS_FOR])
    const worker = (await startWorker(r, sessionCreator(chat))).sessionId
    expect(await r.hostChats(), chat).toContain(worker)
    expect(r.host.isSessionTabVisible(worker), chat).toBe(true)
  }
  expect(r.mine().chats).toEqual([])
})

it('lands the workers of a chat a teammate creates in their Home in their own list', async () => {
  const r = await rig()
  await r.reveal('owner-desk', O)
  const created = await r.create('mate-desk')

  const worker = (await startWorker(r, sessionCreator(created))).sessionId

  expect(r.mine().chats).toEqual([created, worker])
  expect(await r.hostChats()).toEqual([O])
  expect(r.host.isSessionTabVisible(worker)).toBe(false)
})

/** A chat attached at a location the caller names, as a phone's create and `agentSession.ensure`
 *  sent it, signed as the client signed it. The attach-shaped wire form names only codex/claude
 *  handles (retained agents attach through host-resolved intent), and both agents are trimmed:
 *  every call now refuses at the host gate, so what is left to assert is that such a call founds
 *  and stamps nothing. */
function attachAt(
  sessionId: string,
  workspaceId: string,
  expectedRuntimeFence: number | null = null
) {
  const fields = {
    location: { executionHostId: 'local', wslDistro: null, workspaceId, workspaceKind: 'folder' },
    provider: 'codex',
    agent: 'codex',
    accountHome: { variable: 'CODEX_HOME', path: '/home/dev/.codex' },
    runtimeKind: 'native',
    providerHandle: { kind: 'codex', threadId: `thread-${sessionId}` }
  }
  const payloadFingerprint = computeAgentSessionPayloadFingerprint({
    method: 'agentSession.attach',
    sessionId,
    fields: { ...fields, expectedRuntimeFence }
  })
  return {
    envelope: {
      sessionId,
      clientOperationId: `${Date.now()}-${randomUUID().replaceAll('-', '')}`,
      expectedRuntimeFence,
      payloadFingerprint
    },
    ...fields
  }
}

it('stamps a teammate’s chat founded at a location they name, so its workers land in their list', async () => {
  const r = await rig()
  await r.reveal('owner-desk', O)
  stubUserData()

  // Their New chat, founded by their own create intent. (The attach-shaped ensure named only
  // codex/claude handles; both agents are trimmed, so nothing sends it any more.)
  const chat = await createChatAs(r.call, 'mate-desk', `id:${r.workspace}`)
  expect(r.host.deps.store.getRecord(chat)?.location.workspaceId).toBe(r.workspace)
  expect(readBotConversationActsFor(r.runtime, chat)?.actsFor).toMatchObject([
    { kind: 'person', source: 'orca', userId: TEAMMATE.accountId }
  ])
  expect(r.host.isSessionTabVisible(chat)).toBe(false)
  const worker = (await startWorker(r, sessionCreator(chat))).sessionId
  expect(r.mine().chats).toContain(worker)
  expect(await r.hostChats()).toEqual([O])
})

it('never stamps an owner’s old Home chat a teammate names, so its workers stay his', async () => {
  const r = await rig()
  await r.reveal('owner-desk', O)
  stubUserData()

  // O has no record (it predates stamping). An attach-shaped ensure refuses at the host gate, and
  // an attach-shaped create returns its refusal without founding: naming O claims and stamps
  // nothing of the owner's.
  await expect(
    await r.send('mate-desk', 'agentSession.ensure', attachAt(O, r.workspace))
  ).toMatchObject({
    ok: false
  })
  await expect(
    await r.send('mate-desk', 'agentSession.create', attachAt(O, r.workspace))
  ).toMatchObject({
    ok: true,
    result: { ok: false }
  })
  expect(readBotConversationActsFor(r.runtime, O)).toBeUndefined()
  const worker = (await startWorker(r, sessionCreator(O))).sessionId
  expect(await r.hostChats()).toContain(worker)
  expect(r.host.isSessionTabVisible(worker)).toBe(true)
  expect(r.mine().chats).not.toContain(worker)
})
