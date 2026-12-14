import { mkdtempSync, readdirSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { agentJournalItemKey } from '../../../shared/agent-session/journal/agent-session-journal-item-key'
import {
  AGENT_JOURNAL_THREAD_SCOPE,
  type AgentJournalRenderItem
} from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionJournalIdentity } from '../../../shared/agent-session/journal/agent-session-journal-identity'
import { agentJournalTurnBody } from '../../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import { agentSessionJournalProviderHandle } from '../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import { createTrackedJournalOpener } from '../../native-chat/agent-session-journal/store-lifecycle/journal-host-database-test-support'
import { journalLifecycleItemMutation } from '../../native-chat/agent-session-journal/writing/journal-lifecycle-mutation'
import { createLegacyProviderTimelineIdentityScheme } from '../../native-chat/agent-session-timeline/provider-timeline-identity'
import { providerKey } from '../../native-chat/agent-session-timeline/provider-timeline-rows'
import { createDeferredStructuredAgentSessionEventSink } from '../../native-chat/agent-session-wire/journal-ingress/structured-agent-session-event-sink'
import { testEventSinkLogging } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-logger.test-fixture'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { ACP_HANDLE_TRANSPORT } from '../session/acp-structured-agent-definitions'
import { acpNamedTextKey } from '../timeline/acp-turn-messages'
import { catchUpAcpHistory } from './acp-history-catch-up'
import type { AcpLoadHistoryFrame } from './acp-history-replay'

// A conversation copy leaves the target chat's journal holding the source chat's items with their
// identities verbatim (journal-fork-stage-page writes itemId = agentJournalItemKey(input.identity)),
// plus the native_copy history origin when the copy reported its coverage. Before the coverage read
// was restored, that origin was missing and the first resume catch-up re-imported the whole copied
// history under the copy's own provider namespace: every message appeared twice and a large chat
// failed catch-up with `too-large`. These tests lock the resumed-catch-up half of that contract.
// (The fork's origin write itself goes through JournalForkStages.install; the column and value this
// test writes are exactly what that install writes.)

const PROVIDER_SRC = 'ses_opencode_fork_src'
const PROVIDER_DST = 'ses_opencode_fork_dst'
const OPENCODE_DIALECT = acpLaunchSpecFor('opencode')!.dialect
const cleanups: (() => Promise<void> | void)[] = []

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) {
    await cleanup()
  }
})

const COPIED_TURNS = [
  {
    user: 'msg_copy_u1',
    reply: 'msg_copy_a1',
    userText: 'Initial prompt',
    replyText: 'Initial reply'
  },
  {
    user: 'msg_copy_u2',
    reply: 'msg_copy_a2',
    userText: 'Second prompt',
    replyText: 'Second reply'
  }
]

function chunkFrame(kind: 'user' | 'agent', messageId: string, text: string): AcpLoadHistoryFrame {
  return {
    method: 'session/update',
    params: {
      sessionId: PROVIDER_DST,
      update: {
        sessionUpdate: `${kind}_message_chunk`,
        messageId,
        content: { type: 'text', text }
      }
    }
  }
}

/** Seeds exactly what a fork copy leaves: the source chat's items, identities unchanged. */
async function seedForkCopiedJournal(sessionId: string) {
  const journals = createTrackedJournalOpener({ legacyInputs: true })
  const root = mkdtempSync(join(tmpdir(), 'orca-acp-fork-journal-'))
  cleanups.push(async () => {
    await journals.closeAll()
    await rm(root, { recursive: true, force: true })
  })
  const journal = await journals.open({
    identity: {
      sessionId,
      workspaceId: 'workspace-1',
      hostId: 'local',
      agent: 'opencode',
      providerHandle: {
        transport: ACP_HANDLE_TRANSPORT,
        agent: 'opencode',
        nativeId: PROVIDER_DST
      }
    } satisfies AgentSessionJournalIdentity,
    stateDirectory: root,
    now: () => 1_700_000_000
  })
  const deferred = createDeferredStructuredAgentSessionEventSink(testEventSinkLogging())
  deferred.bind({ journal, fence: 1, publish: () => {} })
  const scheme = createLegacyProviderTimelineIdentityScheme({ agent: 'opencode', sessionId })
  const mutations = COPIED_TURNS.flatMap(({ reply, userText, replyText }, index) => {
    const address = { namespace: PROVIDER_SRC, key: providerKey(`native-turn-${index + 1}`) }
    const turnIdentity = scheme.turn(address)
    const turnKey = agentJournalItemKey(turnIdentity)
    const userIdentity = { provider: 'orca' as const, clientMessageId: `native-user-${index + 1}` }
    const userKey = agentJournalItemKey(userIdentity)
    const replyIdentity = scheme.item({
      namespace: PROVIDER_SRC,
      family: 'item',
      thread: PROVIDER_SRC,
      key: providerKey(acpNamedTextKey(reply, 'assistant'))
    })
    return [
      journalLifecycleItemMutation(
        { turnScope: AGENT_JOURNAL_THREAD_SCOPE },
        turnIdentity,
        agentJournalTurnBody({
          turnId: scheme.turnId(address),
          state: 'completed',
          userItemId: userKey
        })
      ),
      journalLifecycleItemMutation(
        { turnScope: { kind: 'turn', turnItemId: turnKey } },
        userIdentity,
        { kind: 'message', role: 'user', blocks: [{ type: 'text', text: userText }] }
      ),
      journalLifecycleItemMutation(
        { turnScope: { kind: 'turn', turnItemId: turnKey } },
        replyIdentity,
        { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text: replyText }] }
      )
    ]
  })
  const admission = deferred.sink.appendLifecycleBatch?.('seed-fork-copy', mutations)
  expect(admission).toEqual({ accepted: true })
  expect(await deferred.sink.written?.()).toEqual({ ok: true })
  deferred.close()
  return { journal, root }
}

function journalDbFile(root: string): string {
  const stack = [root]
  while (stack.length > 0) {
    const dir = stack.pop()!
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
      } else if (/\.(sqlite3?|db)$/.test(entry.name)) {
        return full
      }
    }
  }
  throw new Error(`no journal db under ${root}`)
}

/** Writes the journal_chat_state.history_origin_json the fork install writes for a covered copy. */
function writeForkOrigin(dbFile: string, sessionId: string) {
  const providerHandle = agentSessionJournalProviderHandle({
    agent: 'opencode',
    providerHandle: { transport: ACP_HANDLE_TRANSPORT, agent: 'opencode', nativeId: PROVIDER_DST }
  })
  const stored = {
    providerHandle,
    raw: {
      version: 1,
      kind: 'native_copy',
      providerHandle,
      unit: 'acp-user-message',
      agent: 'opencode',
      ids: COPIED_TURNS.map((turn) => turn.user)
    }
  }
  const db = new DatabaseSync(dbFile)
  try {
    db.exec('BEGIN')
    db.prepare('UPDATE journal_chat_state SET history_origin_json=? WHERE session_id=?').run(
      JSON.stringify(stored),
      sessionId
    )
    db.exec('COMMIT')
  } finally {
    db.close()
  }
}

async function itemsOf(journal: Awaited<ReturnType<typeof seedForkCopiedJournal>>['journal']) {
  const page = await journal.history({ direction: 'tail', limit: 200 })
  if (!page.result.ok) {
    throw new Error('history read failed')
  }
  return page.result.page.items
}

async function resumeCatchUp(
  sessionId: string,
  journal: Awaited<ReturnType<typeof seedForkCopiedJournal>>['journal']
) {
  const deferred = createDeferredStructuredAgentSessionEventSink(testEventSinkLogging())
  deferred.bind({ journal, fence: 1, publish: () => {} })
  const warnings: { message: string; details?: Record<string, unknown> }[] = []
  const logger = {
    warn: (message: string, details?: Record<string, unknown>) => {
      warnings.push({ message, details })
    },
    error: (message: string, details?: Record<string, unknown>) => {
      warnings.push({ message, details })
    }
  }
  const frames: AcpLoadHistoryFrame[] = COPIED_TURNS.flatMap(
    ({ user, reply, userText, replyText }) => [
      chunkFrame('user', user, userText),
      chunkFrame('agent', reply, replyText)
    ]
  )
  try {
    await catchUpAcpHistory({
      sessionId,
      agent: 'opencode',
      providerSessionId: PROVIDER_DST,
      dialect: OPENCODE_DIALECT,
      identity: 'user-message-id',
      frames,
      sink: deferred.sink,
      assertCurrent: () => {},
      logger
    })
    const outcome: {
      warnings: { message: string; details?: Record<string, unknown> }[]
      error: string | null
    } = {
      warnings,
      error: null
    }
    return outcome
  } catch (error) {
    return {
      warnings,
      error: error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    }
  } finally {
    deferred.close()
  }
}

const textsOf = (items: readonly AgentJournalRenderItem[]) =>
  items.flatMap((item) =>
    item.body.kind === 'message'
      ? item.body.blocks.map((block) => (block.type === 'text' ? block.text : ''))
      : []
  )

describe('a copied opencode chat resumed with the fork coverage origin', () => {
  it('keeps the copied journal instead of importing its history again', async () => {
    const sessionId = 'session-fork-journal-covered'
    const { journal, root } = await seedForkCopiedJournal(sessionId)
    const before = await itemsOf(journal)
    expect(before).toHaveLength(COPIED_TURNS.length * 3)
    writeForkOrigin(journalDbFile(root), sessionId)

    const { warnings, error } = await resumeCatchUp(sessionId, journal)
    expect(error).toBeNull()
    expect(warnings).toEqual([])

    const after = await itemsOf(journal)
    expect(after).toHaveLength(before.length)
    expect(textsOf(after)).toEqual(textsOf(before))
  })

  it('without the origin the first resume re-imports the copied history (what the coverage read prevents)', async () => {
    const sessionId = 'session-fork-journal-uncovered'
    const { journal } = await seedForkCopiedJournal(sessionId)
    const before = await itemsOf(journal)
    expect(before).toHaveLength(COPIED_TURNS.length * 3)

    const { warnings, error } = await resumeCatchUp(sessionId, journal)
    // The re-import itself stays silent; the duplication is the observable damage.
    expect(error).toBeNull()
    expect(warnings).toEqual([])

    const after = await itemsOf(journal)
    expect(after).toHaveLength(before.length + COPIED_TURNS.length * 3)
    expect(textsOf(after)).toEqual([...textsOf(before), ...textsOf(before)])
  })
})
