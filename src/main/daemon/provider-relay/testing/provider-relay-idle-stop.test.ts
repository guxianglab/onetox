import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProviderRelayIdleStop } from '../provider-relay-idle-stop'
import { readProviderRelayDetachPolicy } from '../provider-relay-detach-policy'
import { ProviderRelayPendingRequests } from '../provider-relay-pending-requests'
import { ProviderRelayCarriedWork } from '../../../provider-relay/provider-relay-carried-work'
import { acpRelayWorkMarkers } from '../../../acp/process/acp-relay-work-markers'

const IDLE_MS = 30 * 60_000

/** The relay policy's markers as a retained agent (OpenCode) hands them to the daemon. */
const MARKERS = acpRelayWorkMarkers('opencode').markers

/** OpenCode reports a subagent's life as a child status update. */
const childUpdate = (status: string, childSessionId: string) =>
  JSON.stringify({
    method: 'opencode/session/child_update',
    params: { type: 'status', status, childSessionId }
  })
/** A background task's call update is what ends a task the detach handed over. */
const taskUpdate = (toolCallId: string, status: string) =>
  JSON.stringify({
    method: 'session/update',
    params: { update: { sessionUpdate: 'tool_call_update', toolCallId, status } }
  })

function policy(open?: Record<string, string[][]>) {
  const read = readProviderRelayDetachPolicy({
    idleStopMs: IDLE_MS,
    markers: MARKERS,
    ...(open ? { open } : {})
  })
  if (!read) {
    throw new Error('policy refused')
  }
  return read
}

const emptyOpen = { task: [], subagent: [] }

function rig() {
  const state: { attached: boolean; pending: number; unacked: string[] | null } = {
    attached: true,
    pending: 0,
    unacked: []
  }
  const stop = vi.fn()
  const idle = new ProviderRelayIdleStop({
    attached: () => state.attached,
    live: () => true,
    pendingCount: () => state.pending,
    unacked: () => state.unacked?.map((line, i) => ({ seq: i + 1, line })) ?? null,
    stop
  })
  idle.configure(policy())
  const line = (text: string) => {
    if (state.attached) {
      state.unacked?.push(text)
    }
    idle.observeAgentLine(text)
  }
  const detach = (open?: Record<string, string[][]>) => {
    state.attached = false
    idle.arm(policy(open))
  }
  return { idle, state, stop, line, detach }
}

describe('provider relay idle stop', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('is idle exactly when no turn, approval or agent-reported background work is open', async () => {
    const r = rig()
    r.detach({ subagent: [['child-1']] })
    r.line(childUpdate('running', 'child-2'))
    r.line(childUpdate('completed', 'child-1'))
    await vi.advanceTimersByTimeAsync(3 * IDLE_MS)
    // The reported subagent outlived the handed one: a background task keeps the agent.
    expect(r.stop).not.toHaveBeenCalled()
    r.line(childUpdate('completed', 'child-2'))
    r.state.pending = 1
    await vi.advanceTimersByTimeAsync(3 * IDLE_MS)
    expect(r.stop).not.toHaveBeenCalled()
    // Detached, only the agent's own line can settle a request; the busy check waits for it.
    r.state.pending = 0
    await vi.advanceTimersByTimeAsync(3 * IDLE_MS)
    expect(r.stop).not.toHaveBeenCalled()
    r.line(JSON.stringify({ jsonrpc: '2.0', id: 7, result: { stopReason: 'end_turn' } }))
    await vi.advanceTimersByTimeAsync(IDLE_MS + 1_000)
    expect(r.stop).toHaveBeenCalledTimes(1)
  })

  it('counts lines the app had not acked at detach, and never stops without an open set', async () => {
    const late = rig()
    late.line(childUpdate('running', 'child-1'))
    late.detach(emptyOpen)
    await vi.advanceTimersByTimeAsync(3 * IDLE_MS)
    expect(late.stop).not.toHaveBeenCalled()

    const journaled = rig()
    journaled.line(childUpdate('running', 'child-1'))
    journaled.line(childUpdate('completed', 'child-1'))
    journaled.state.unacked = []
    journaled.detach(emptyOpen)
    await vi.advanceTimersByTimeAsync(IDLE_MS + 1_000)
    expect(journaled.stop).toHaveBeenCalledTimes(1)

    const spilled = rig()
    spilled.state.unacked = null
    spilled.detach(emptyOpen)
    await vi.advanceTimersByTimeAsync(3 * IDLE_MS)
    expect(spilled.stop).not.toHaveBeenCalled()

    const dropped = rig()
    dropped.detach()
    await vi.advanceTimersByTimeAsync(3 * IDLE_MS)
    expect(dropped.stop).not.toHaveBeenCalled()
  })

  it('counts an app request named as work (an ACP turn) until the agent answers it', () => {
    const pending = new ProviderRelayPendingRequests()
    pending.workMethods = new Set(['session/prompt'])
    pending.observeClientData('{"jsonrpc":"2.0","id":7,"method":"session/prompt","params":{}}\n')
    pending.observeClientData('{"jsonrpc":"2.0","id":8,"method":"session/cancel","params":{}}\n')
    const agent = (line: string, seq: number) => pending.observeAgentLine({ seq, line })
    agent('{"jsonrpc":"2.0","method":"session/update","params":{"update":{}}}', 1)
    agent('{"jsonrpc":"2.0","id":8,"result":null}', 2)
    expect(pending.working.size).toBe(1)
    agent('{"jsonrpc":"2.0","id":7,"result":{"stopReason":"end_turn"}}', 3)
    expect(pending.working.size).toBe(0)
  })

  it('still counts background work from before the first restart at the second quit', async () => {
    const r = rig()
    r.detach({ task: [['call-1']] })
    // The next launch attaches: its session never saw call-1 start, so the daemon hands it over.
    r.state.attached = true
    r.idle.disarm()
    const carried = new ProviderRelayCarriedWork(MARKERS)
    carried.take(r.idle.carriedWork().openWork)
    const second = carried.merge(emptyOpen)
    r.detach(second ?? undefined)
    await vi.advanceTimersByTimeAsync(3 * IDLE_MS)
    expect(r.stop).not.toHaveBeenCalled()

    // Seen ending while attached, it is dropped, and the chat can idle-stop again.
    carried.observe(taskUpdate('call-1', 'completed'))
    expect(carried.merge(emptyOpen)).toEqual(emptyOpen)
  })

  it('names background work that ended while detached, once only, so the next app settles it', () => {
    const r = rig()
    r.detach({ task: [['call-1']], subagent: [] })
    r.line(taskUpdate('call-1', 'completed'))
    r.state.attached = true
    r.idle.disarm()
    expect(r.idle.carriedWork()).toEqual({
      openWork: emptyOpen,
      endedWork: { task: [['call-1']] },
      openWorkTracked: true
    })
    // That app restated and settled it; its own detach and the attach after list nothing ended.
    r.detach(emptyOpen)
    r.state.attached = true
    r.idle.disarm()
    expect(r.idle.carriedWork().endedWork).toBeUndefined()

    // An app killed after it was handed an end (its stream dropped, so nothing was tracked) may
    // have acked that end: the next app is never told to restate it.
    r.detach({ task: [['call-1']] })
    r.line(taskUpdate('call-1', 'completed'))
    r.state.attached = true
    r.idle.disarm()
    expect(r.idle.carriedWork().endedWork).toEqual({ task: [['call-1']] })
    r.state.attached = false
    r.idle.arm(null)
    r.state.attached = true
    r.idle.disarm()
    expect(r.idle.carriedWork().endedWork).toBeUndefined()
  })

  it('an app killed after it saw handed work end never leaves the next app that work open', () => {
    const r = rig()
    r.detach({ task: [['call-1']], subagent: [] })
    r.state.attached = true
    r.idle.disarm()
    expect(r.idle.carriedWork()).toEqual({
      openWork: { task: [['call-1']], subagent: [] },
      openWorkTracked: true
    })
    // The attached app sees the work end and acks it, then is killed: its stream just drops.
    r.line(taskUpdate('call-1', 'completed'))
    r.state.attached = false
    r.idle.arm(null)
    r.state.attached = true
    r.idle.disarm()
    expect(r.idle.carriedWork()).toEqual({ openWork: {} })
    // The next app's own detach then names nothing open, so the idle stop runs.
    r.detach(emptyOpen)
    vi.advanceTimersByTime(IDLE_MS)
    expect(r.stop).toHaveBeenCalledOnce()
  })

  it('work a detach could not account for holds that window only, never the next app', () => {
    const r = rig()
    // Lines the app hadn't acked are only in the file: the daemon can't say what they opened.
    r.state.unacked = null
    r.detach(emptyOpen)
    vi.advanceTimersByTime(IDLE_MS)
    expect(r.stop).not.toHaveBeenCalled()
    // The next app replays those lines from its cursor, so it is handed nothing it can't end.
    r.state.attached = true
    r.state.unacked = []
    r.idle.disarm()
    expect(r.idle.carriedWork().openWork).toEqual(emptyOpen)
    r.detach(emptyOpen)
    vi.advanceTimersByTime(IDLE_MS)
    expect(r.stop).toHaveBeenCalledOnce()
  })
})
