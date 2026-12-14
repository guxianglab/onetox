import { afterEach, expect, it, vi } from 'vitest'
import { AGENT_SESSION_HARNESS_SWITCHED_PRESENTATION } from '../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch'
import {
  createQueuedMessageTestRig,
  type QueuedMessageTestRig
} from './structured-agent-session-queued-message-rig.test-fixture'
import { HOST_TEST_SESSION as SESSION } from './structured-agent-session-host-test-data.test-fixture'
import { AgentSessionAcquisitionRefusal } from '../../providers/structured-agent-session-adapter-errors'
import { eventually } from './structured-agent-session-queued-message-rig-provider.test-fixture'

vi.mock(
  '../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch-release',
  () => ({ isAgentSessionProviderSwitchReleased: () => true })
)

let rig: QueuedMessageTestRig | undefined
afterEach(async () => {
  vi.restoreAllMocks()
  await rig?.dispose()
  rig = undefined
})

const dshHome = { variable: 'DSH_HOME', path: '/private-fixture/dsh' } as const
const opencode2Home = { kind: 'opencode', locator: { kind: 'unmanaged' } } as const

async function dividers(current: QueuedMessageTestRig) {
  const page = await current.host.history({ sessionId: SESSION, direction: 'tail' })
  return page.ok
    ? page.page.items.filter(
        (item) =>
          item.body.kind === 'status' &&
          item.body.presentation === AGENT_SESSION_HARNESS_SWITCHED_PRESENTATION
      )
    : []
}

it('keeps the switch when its first launch fails, shows why, and recovers by Retry or a pick back', async () => {
  rig = await createQueuedMessageTestRig({
    restartable: true,
    hostDeps: {
      isProviderSwitchReleased: () => true,
      resolveSwitchAccountHome: async (agent) => (agent === 'opencode2' ? opencode2Home : dshHome)
    }
  })
  const current = rig
  const first = await current.workingSend()
  await current.settleAccepted(first, 'first')
  const before = current.dispatch.mock.calls.length

  current.failNextStart(new AgentSessionAcquisitionRefusal('Not logged in', 'notSignedIn'))
  const sent = current.send('Start on DSH', undefined, { targetSelection: { agent: 'dsh' } })
  expect(await sent.result).toMatchObject({ ok: true })
  const returned = async () => {
    const page = await current.host.history({ sessionId: SESSION, direction: 'tail' })
    return page.ok ? page.page.queuedMessages?.find((card) => card.state === 'returned') : undefined
  }
  // The chat stays on DSH with its divider; the card says why, in words the user can act on.
  await eventually(async () =>
    expect(await returned()).toMatchObject({
      returnedReason:
        'Sign in to DeepSeek Harness with `dsh web` on the computer running this chat.'
    })
  )
  expect(current.store.getRecord(SESSION)?.provider).toBe('dsh')
  expect(await dividers(current)).toHaveLength(1)
  expect(current.dispatch.mock.calls).toHaveLength(before)

  // Signed in now: Retry relaunches DSH for that message.
  const card = await returned()
  expect(await current.sendNow(card!.messageId)).toMatchObject({ ok: true })
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(before + 1))
  expect(current.store.getRecord(SESSION)?.provider).toBe('dsh')
  await current.settleAccepted(current.dispatch.mock.calls[before]![0].clientMessageId, 'dsh')

  // A pick back sends on the old agent.
  const back = current.send('Back on OpenCode 2', undefined, {
    targetSelection: { agent: 'opencode2' }
  })
  expect(await back.result).toMatchObject({ ok: true })
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(before + 2))
  expect(current.store.getRecord(SESSION)?.provider).toBe('opencode2')
})

it('never makes Stop wait on a pick resolving its account, and a late account stages nothing', async () => {
  let release: (home: typeof dshHome) => void = () => {}
  const resolving = new Promise<typeof dshHome>((resolve) => (release = resolve))
  const resolveSwitchAccountHome = vi.fn(() => resolving)
  rig = await createQueuedMessageTestRig({
    restartable: true,
    hostDeps: { isProviderSwitchReleased: () => true, resolveSwitchAccountHome }
  })
  const current = rig
  const running = await current.workingSend()
  const picked = current.send('On DSH', 'queue-if-active', {
    targetSelection: { agent: 'dsh' }
  })
  expect(await picked.result).toMatchObject({ ok: true })
  await current.settleAccepted(running, 'running')
  await eventually(() => expect(resolveSwitchAccountHome).toHaveBeenCalled())

  // Stop answers while the account is still being read, and later sends no longer wait on it.
  expect(await current.stop()).toMatchObject({ ok: true })
  const before = current.dispatch.mock.calls.length
  const next = current.send('Still on OpenCode 2', undefined, {
    targetSelection: { agent: 'opencode2' }
  })
  expect(await next.result).toMatchObject({ ok: true })
  await eventually(() => expect(current.dispatch.mock.calls).toHaveLength(before + 1))
  release(dshHome)
  await Promise.resolve()
  expect(current.store.getRecord(SESSION)?.provider).toBe('opencode2')
})

it('returns a pick whose account fails and never reports its send as admitted', async () => {
  const onMessageAdmitted = vi.fn()
  rig = await createQueuedMessageTestRig({
    restartable: true,
    hostDeps: {
      isProviderSwitchReleased: () => true,
      onMessageAdmitted,
      resolveSwitchAccountHome: async () => {
        throw new Error('no key')
      }
    }
  })
  const current = rig
  const running = await current.workingSend()
  const picked = current.send('On DSH', 'queue-if-active', {
    targetSelection: { agent: 'dsh' }
  })
  expect(await picked.result).toMatchObject({ ok: true })
  onMessageAdmitted.mockClear()
  await current.settleAccepted(running, 'running')
  await eventually(async () => {
    const page = await current.host.history({ sessionId: SESSION, direction: 'tail' })
    expect(page.ok && page.page.queuedMessages?.[0]).toMatchObject({ state: 'returned' })
  })
  expect(onMessageAdmitted).not.toHaveBeenCalled()
  expect(current.store.getRecord(SESSION)?.provider).toBe('opencode2')
})
