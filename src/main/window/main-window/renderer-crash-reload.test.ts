// Review acceptance: loads that crash right after finishing must never reset the budget, and
// once it is exhausted the reloads actually stop (no pending timer fires either).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRendererCrashReloadGuard } from './renderer-crash-reload'

function makeGuard() {
  const reloads = vi.fn()
  const marks = vi.fn()
  const logs: string[] = []
  const guard = createRendererCrashReloadGuard({
    isWindowClosing: () => false,
    reloadMainWindow: reloads,
    markReloadExpected: marks,
    log: (message) => logs.push(message)
  })
  // Persisted crash details arrive as plain renderer-reported data; only `reason` is read here.
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fixture stores only the fields the guard reads, while the handler's parameter carries the full persisted shape.
  const crashDetails = {
    reason: 'render-process-gone'
  } as unknown as Parameters<typeof guard.onCrash>[0]
  const crash = () => guard.onCrash(crashDetails, false)
  return { guard, crash, reloads, marks, logs }
}

describe('the renderer crash reload guard', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stops reloading when every load crashes right after finishing', () => {
    const { guard, crash, reloads } = makeGuard()
    for (let round = 0; round < 3; round++) {
      expect(crash()).toBe(true)
      vi.advanceTimersByTime(1_000)
      guard.onLoad()
      // Dies immediately after its load, well inside the streak window and the stable period.
      vi.advanceTimersByTime(500)
    }
    expect(reloads).toHaveBeenCalledTimes(3)
    // The fourth crash exhausts the budget and nothing reloads afterwards.
    expect(crash()).toBe(false)
    vi.advanceTimersByTime(10 * 60_000)
    expect(reloads).toHaveBeenCalledTimes(3)
  })

  it('cancels a pending reload once the budget is exhausted', () => {
    const { crash, reloads } = makeGuard()
    expect(crash()).toBe(true)
    expect(crash()).toBe(true)
    expect(crash()).toBe(true)
    expect(crash()).toBe(false)
    vi.advanceTimersByTime(60_000)
    expect(reloads).not.toHaveBeenCalled()
  })

  it('restarts the budget only after a load survived the stable period', () => {
    const { guard, crash, reloads } = makeGuard()
    expect(crash()).toBe(true)
    vi.advanceTimersByTime(1_000)
    guard.onLoad()
    vi.advanceTimersByTime(30_000)
    // The stable load proves recovery: this crash starts a fresh streak.
    expect(crash()).toBe(true)
    vi.advanceTimersByTime(1_000)
    guard.onLoad()
    vi.advanceTimersByTime(30_000)
    expect(crash()).toBe(true)
    vi.advanceTimersByTime(1_000)
    guard.onLoad()
    vi.advanceTimersByTime(30_000)
    expect(crash()).toBe(true)
    expect(reloads).toHaveBeenCalledTimes(3)
  })

  it('keeps reloading a renderer that recovers with stable loads in between', () => {
    const { guard, crash, reloads } = makeGuard()
    for (let round = 0; round < 5; round++) {
      expect(crash()).toBe(true)
      vi.advanceTimersByTime(1_000)
      guard.onLoad()
      vi.advanceTimersByTime(31_000)
    }
    expect(reloads).toHaveBeenCalledTimes(5)
  })

  it('spends one stable load once: crashes before the next load finishes cannot reset the budget again', () => {
    const { guard, crash, reloads } = makeGuard()
    // A boot load finishes and survives the stable period, proving recovery exactly once.
    guard.onLoad()
    vi.advanceTimersByTime(35_000)
    // Review round 2 scenario: every reload after that crashes before any load finishes, so
    // `did-finish-load` never fires again and each crash lands on the same spent budget.
    const allowed = Array.from({ length: 6 }, () => {
      const result = crash()
      vi.advanceTimersByTime(1_000)
      return result
    })
    // Three reloads total: the spent stable load reset the streak once, then the consecutive
    // crashes exhausted it. Crashes 4-6 and every later one are refused.
    expect(allowed).toEqual([true, true, true, false, false, false])
    expect(reloads).toHaveBeenCalledTimes(3)
    // Still inside the streak window with no new stable load: refusing continues.
    expect(crash()).toBe(false)
    vi.advanceTimersByTime(1_000)
    expect(reloads).toHaveBeenCalledTimes(3)
  })

  it('never re-judges a crashed load stable at the 30-second line: the fourth reload is refused', () => {
    const { guard, crash, reloads } = makeGuard()
    guard.onLoad()
    // Review round 3 scenario: the first crash lands one second before the load would prove
    // stability, and no load ever finishes again.
    vi.advanceTimersByTime(29_000)
    const allowed = Array.from({ length: 4 }, () => {
      const result = crash()
      vi.advanceTimersByTime(1_000)
      return result
    })
    // Any crash consumes the load's timestamp at once, so the crashes at 30s/31s cannot spend
    // the already-crashed load as a fresh stable streak: the fourth reload is refused.
    expect(allowed).toEqual([true, true, true, false])
    expect(reloads).toHaveBeenCalledTimes(3)
  })

  it('runs a true rolling window: the budget never reopens mid-span across the 60-second edge', () => {
    const { crash, reloads } = makeGuard()
    let atSeconds = 0
    const crashAt = (secondsFromStart: number) => {
      vi.advanceTimersByTime((secondsFromStart - atSeconds) * 1_000)
      atSeconds = secondsFromStart
      return crash()
    }
    // Review round 3 boundary probe: no stable load anywhere, crashes straddling the 60-second
    // edge. At 65s the first crash has expired, so three crashes remain in the window; at 66s
    // four crashes fall inside one rolling span and the old fixed window would have reset.
    expect(crashAt(0)).toBe(true)
    expect(crashAt(50)).toBe(true)
    expect(crashAt(55)).toBe(true)
    expect(crashAt(65)).toBe(true)
    expect(crashAt(66)).toBe(false)
    expect(reloads).toHaveBeenCalledTimes(4)
  })

  it('caps five crashes inside one rolling 60-second span instead of accepting them all', () => {
    const { crash, reloads } = makeGuard()
    // Review round 3 probe in milliseconds from boot: the old window anchored on the first
    // crash accepted all six events even though five share one rolling span.
    let atMs = 0
    const allowed = [1_000, 59_900, 60_900, 62_000, 63_000, 64_000].map((offsetMs) => {
      vi.advanceTimersByTime(offsetMs - atMs)
      atMs = offsetMs
      return crash()
    })
    expect(allowed).toEqual([true, true, true, true, false, false])
    expect(reloads).toHaveBeenCalledTimes(4)
    // A further crash while four crashes remain inside a rolling span stays refused.
    vi.advanceTimersByTime(1_000)
    expect(crash()).toBe(false)
    expect(reloads).toHaveBeenCalledTimes(4)
  })

  it('reopens the budget only by natural expiry after quiet, without any stable load', () => {
    const { crash, reloads } = makeGuard()
    expect(crash()).toBe(true)
    expect(crash()).toBe(true)
    expect(crash()).toBe(true)
    expect(crash()).toBe(false)
    // The refused crash cancelled the pending reload, so the spent window sits silently.
    vi.advanceTimersByTime(60_001)
    expect(reloads).not.toHaveBeenCalled()
    // After 60 seconds of quiet every recorded crash has expired, so the next crash starts a
    // fresh window on its own — no stable load is required for expiry (only for an instant
    // reset), and the renewed budget is again capped at three.
    expect(crash()).toBe(true)
    vi.advanceTimersByTime(1_000)
    expect(reloads).toHaveBeenCalledTimes(1)
    expect(crash()).toBe(true)
    vi.advanceTimersByTime(1_000)
    expect(reloads).toHaveBeenCalledTimes(2)
    expect(crash()).toBe(true)
    vi.advanceTimersByTime(1_000)
    expect(reloads).toHaveBeenCalledTimes(3)
    expect(crash()).toBe(false)
    expect(reloads).toHaveBeenCalledTimes(3)
  })
})
