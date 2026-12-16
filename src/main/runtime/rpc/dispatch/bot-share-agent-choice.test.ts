// A teammate starts a shared agent's chat on the agents its owner's + menu offers, and learns no more
// of the owner's computer than that list.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OrcaRuntimeService } from '../../orca-runtime'
import { closeBotsDbStores } from '../../../bots/db-worker/bots-db-worker-entry'
import { inProcessBotsDbWorkerClient } from '../../../bots/bot-work-worker.test-fixture'
import { stopStructuredAgentSessionRuntime } from '../../agent-session/installation/structured-agent-session-runtime'
import { closeTestJournalHostDatabases } from '../../../native-chat/agent-session-journal/store-lifecycle/journal-host-database-test-support'
import type { BotShareCallerScope } from '../callers/rpc-caller-scope'
import { RpcDispatcher } from '../dispatcher'
import { BOT_METHODS } from '../methods/bots'
import { BOT_AGENT_CHOICES_METHOD } from '../methods/bots-agent-choices'
import { makeTestBot } from '../../../bots/bot.test-fixture'

// This computer offers OpenCode, OpenCode 2 and DSH; its owner turned DSH off.
vi.mock('../../../preflight/workspace-agent-detection', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  detectAgentsOnHost: vi.fn(async () => ['opencode', 'opencode2', 'dsh'])
}))

const SCOPE: BotShareCallerScope = {
  kind: 'bot-share',
  botId: 'bot-shared',
  accountId: 'acct-alice'
}

let dispatcher: RpcDispatcher
let runtime: DispatchRuntime | null = null

// The real bots DB worker is a thread that stays alive for its 60s idle window holding its SQLite
// handles under the per-file userData, so the suite's cleanup races it and loses (EBUSY). The
// in-process client is the same protocol; afterEach releases it with the stores the session start
// opened under the profile.
class DispatchRuntime extends OrcaRuntimeService {
  protected override createBotsDbWorkerClient() {
    return inProcessBotsDbWorkerClient()
  }

  /** As its process exiting would: the orchestration database this runtime opened lazily. */
  closeOrchestrationDb(): void {
    this._orchestrationDb?.close()
    this._orchestrationDb = null
  }
}

beforeEach(() => {
  runtime = new DispatchRuntime()
  vi.spyOn(runtime.bots, 'list').mockReturnValue([
    makeTestBot({ id: 'bot-shared', agent: 'opencode' })
  ])
  vi.spyOn(runtime.bots, 'assertEnabled').mockImplementation(() => {})
  vi.spyOn(runtime, 'requireStore').mockReturnValue(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the agent menu reads only the disabled agents.
    {
      getSettings: () => ({ disabledTuiAgents: ['dsh'] })
    } as never
  )
  vi.spyOn(runtime, 'subscribeStructuredAgentAvailability').mockImplementation((read) => {
    read(['opencode', 'opencode2', 'dsh'].map((agent) => ({ agent, state: 'available' as const })))
    return () => {}
  })
  dispatcher = new RpcDispatcher({
    runtime,
    methods: [
      ...BOT_METHODS.filter((method) => method.name === 'bots.session.start'),
      BOT_AGENT_CHOICES_METHOD
    ]
  })
})

afterEach(async () => {
  vi.restoreAllMocks()
  await stopStructuredAgentSessionRuntime()
  await closeTestJournalHostDatabases()
  runtime?.closeOrchestrationDb()
  runtime = null
  closeBotsDbStores()
})

const asTeammate = (method: string, params: unknown) =>
  dispatcher.dispatch(
    { id: 'r1', authToken: '', method, params },
    { callerScope: SCOPE, pairedDeviceId: 'share-device', clientKind: 'runtime' }
  )

it('answers a teammate only the agents the owner’s + menu offers for a new chat', async () => {
  const response = await asTeammate('bots.agentChoices', undefined)
  expect(response).toMatchObject({ ok: true })
  expect(response.ok && response.result).toEqual({
    newChatAgents: [{ agent: 'opencode' }, { agent: 'opencode2' }]
  })
})

it('refuses a teammate’s new chat on an agent the owner’s + menu doesn’t offer', async () => {
  const refused = await asTeammate('bots.session.start', { botId: 'bot-shared', agent: 'dsh' })
  expect(refused.ok).toBe(false)
  expect(JSON.stringify(refused)).toContain('agent_not_offered')
})

it('lets a teammate’s new chat through on an agent the owner’s + menu offers', async () => {
  // Past the gate the chat host isn't installed here, so the start fails later, for that reason alone.
  const started = await asTeammate('bots.session.start', {
    botId: 'bot-shared',
    agent: 'opencode2'
  })
  expect(JSON.stringify(started)).not.toContain('agent_not_offered')
})
