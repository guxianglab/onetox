import { afterEach, expect, it, vi } from 'vitest'
import { agentSessionRefusalNotice } from '../../../../../shared/agent-session/failures/agent-session-refusal-notice'
import {
  createQueuedMessageTestRig,
  type QueuedMessageTestRig
} from './structured-agent-session-queued-message-rig.test-fixture'
import { HOST_TEST_SESSION as SESSION } from './structured-agent-session-host-test-data.test-fixture'
import { eventually } from './structured-agent-session-queued-message-rig-provider.test-fixture'

const gate = vi.hoisted(() => ({ released: true }))
vi.mock(
  '../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch-release',
  () => ({ isAgentSessionProviderSwitchReleased: () => gate.released })
)

let rig: QueuedMessageTestRig | undefined
afterEach(async () => {
  gate.released = true
  await rig?.dispose()
  rig = undefined
})

const dshHome = { variable: 'DSH_HOME', path: '/private-fixture/dsh' } as const
const dshTupleModel = '["deepseek-official","deepseek-v4-flash"]'
const dshTupleModel2 = '["deepseek-official","deepseek-v4-pro"]'
const opencode2Model = 'anthropic/claude-sonnet'
const opencode2Model2 = 'anthropic/claude-haiku'

async function switchingRig(
  resolveSwitchAccountHome: (...args: unknown[]) => Promise<typeof dshHome> = async () => dshHome
): Promise<QueuedMessageTestRig> {
  rig = await createQueuedMessageTestRig({
    restartable: true,
    hostDeps: { isProviderSwitchReleased: () => gate.released, resolveSwitchAccountHome }
  })
  return rig
}

async function rigOn(permissionMode: string): Promise<QueuedMessageTestRig> {
  const current = await switchingRig()
  await current.store.replaceSessionOptions({
    sessionId: SESSION,
    fence: current.store.getConversation(SESSION)!.currentFence,
    permissionMode,
    now: 1_700_000_000_000
  })
  return current
}

it.each(['full-access', 'own'])(
  'never lets a queued pick for %s widen what the chat may do',
  async (picked) => {
    const current = await rigOn('ask')
    const running = await current.workingSend()
    const sent = current.send('DSH, wider', 'queue-if-active', {
      targetSelection: { agent: 'dsh', permissionMode: picked }
    })
    expect(await sent.result).toMatchObject({ ok: true })
    await current.settleAccepted(running, 'running')
    await eventually(() => expect(current.store.getRecord(SESSION)?.provider).toBe('dsh'))
    expect(current.store.getRecord(SESSION)?.permissionMode).toBe('ask')
  }
)

it("runs each picked card with its own pick's model, never the outgoing agent's", async () => {
  const current = await switchingRig()
  const running = await current.workingSend()
  const outgoing = { model: opencode2Model, effort: 'max' }
  for (const [text, model] of [
    ['First on DSH', dshTupleModel],
    ['Second on DSH', dshTupleModel2]
  ] as const) {
    // An over-long effort drops only itself, never the valid model beside it.
    const queued = current.send(text, 'queue-if-active', {
      carried: outgoing,
      targetSelection: { agent: 'dsh', options: { model, effort: 'x'.repeat(65) } }
    })
    expect(await queued.result).toMatchObject({ ok: true })
  }
  await current.settleAccepted(running, 'running')
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(2))
  expect(current.dispatch.mock.calls[1]![0].executionOptions?.model).toBe(dshTupleModel)

  await current.settleAccepted(current.dispatch.mock.calls[1]![0].clientMessageId, 'first-dsh')
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(3))
  expect(current.store.getRecord(SESSION)?.provider).toBe('dsh')
  expect(current.dispatch.mock.calls[2]![0].executionOptions?.model).toBe(dshTupleModel2)
  expect(current.dispatch.mock.calls[2]![0].executionOptions?.effort).not.toBe('max')
})

it('resolves the target account under the permission mode the switch commits', async () => {
  const resolve = vi.fn(async () => dshHome)
  const current = await switchingRig(resolve)
  const first = await current.workingSend()
  await current.settleAccepted(first, 'first')

  const sent = current.send('Ask first on DSH', undefined, {
    targetSelection: { agent: 'dsh', permissionMode: 'ask' }
  })
  expect(await sent.result).toMatchObject({ ok: true })
  await eventually(() => expect(current.store.getRecord(SESSION)?.provider).toBe('dsh'))
  expect(resolve).toHaveBeenCalledWith(
    'dsh',
    expect.anything(),
    current.store.getRecord(SESSION)?.permissionMode
  )
})

// Composed on Opus, then picked Sonnet for the same agent while switching was on.
async function queueSonnetPick(): Promise<{
  current: QueuedMessageTestRig
  running: string
  messageId: string
}> {
  const current = await switchingRig()
  const running = await current.workingSend()
  const queued = await current.send('Picked model', 'queue-if-active', {
    carried: { model: opencode2Model },
    targetSelection: { agent: 'opencode2', options: { model: opencode2Model2 } }
  }).result
  if (!queued.ok || !('queued' in queued.value)) {
    throw new Error('expected the pick to queue')
  }
  return { current, running, messageId: queued.value.queued.messageId }
}

it.each([
  [true, opencode2Model2],
  [false, opencode2Model]
])('runs a queued pick with switching on=%s on %s', async (released, model) => {
  const { current, running } = await queueSonnetPick()
  gate.released = released
  await current.settleAccepted(running, 'running')
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(2))
  expect(current.dispatch.mock.calls[1]![0].executionOptions?.model).toBe(model)
})

it.each([
  [true, opencode2Model2],
  [false, opencode2Model]
])('sends a queued pick now with switching on=%s on %s', async (released, model) => {
  const { current, messageId } = await queueSonnetPick()
  expect(await current.stop()).toMatchObject({ ok: true })
  gate.released = released
  const before = current.dispatch.mock.calls.length
  expect(await current.sendNow(messageId)).toMatchObject({ ok: true })
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(before + 1))
  expect(current.dispatch.mock.calls[before]![0].executionOptions?.model).toBe(model)
})

it("sends a card picked for another agent now on that agent, with the pick's options", async () => {
  const current = await switchingRig()
  const running = await current.workingSend()
  const queued = await current.send('For DSH', 'queue-if-active', {
    carried: { model: opencode2Model },
    targetSelection: { agent: 'dsh', options: { model: dshTupleModel2 } }
  }).result
  if (!queued.ok || !('queued' in queued.value)) {
    throw new Error('expected the pick to queue')
  }
  expect(await current.stop()).toMatchObject({ ok: true })
  const before = current.dispatch.mock.calls.length
  expect(await current.sendNow(queued.value.queued.messageId)).toMatchObject({ ok: true })
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(before + 1))
  expect(current.dispatch.mock.calls[before]![0].executionOptions?.model).toBe(dshTupleModel2)
  expect(current.store.getRecord(SESSION)?.provider).toBe('dsh')
  expect(running).toBeDefined()
})

it('refuses a pick that would drop the approvals the chat asks for, in words the composer shows', async () => {
  const current = await rigOn('ask')
  const sent = current.send('On Pi', undefined, { targetSelection: { agent: 'pi' } })
  const result = await sent.result
  expect(result).toMatchObject({
    ok: false,
    refusal: { details: { reason: 'pickDropsApprovals' } }
  })
  expect(!result.ok && agentSessionRefusalNotice(result.refusal, 'send')).toBe(
    "That agent can't ask before it acts, and this chat asks for approval, so the chat stays on its agent. Your message was not sent."
  )
  expect(current.store.getRecord(SESSION)?.provider).toBe('opencode2')
  expect(current.dispatch.mock.calls).toHaveLength(0)
})

it('refuses a pick to an agent that never asks from a chat with no saved mode, which asks', async () => {
  const current = await switchingRig()
  expect(current.store.getRecord(SESSION)?.permissionMode).toBeUndefined()
  const sent = current.send('On Pi', undefined, { targetSelection: { agent: 'pi' } })
  expect(await sent.result).toMatchObject({ ok: false })
  expect(current.store.getRecord(SESSION)?.provider).toBe('opencode2')
})
