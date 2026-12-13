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
})
