// Minimal local auto-reload after the main window's renderer crashes: the deleted
// renderer-recovery chain's one user-visible behavior kept, without its cloud crash reporting.
// Reloads are bounded, so a renderer that dies on boot cannot loop the window forever.
import type { RenderProcessGoneDetails } from 'electron'

/** How long one crash stays counted in the rolling streak window. */
const CRASH_RELOAD_STREAK_WINDOW_MS = 60_000
/** How long a load must survive before it alone proves recovery and restarts the budget. */
const CRASH_RELOAD_STABLE_LOAD_MS = 30_000
/** Crashes allowed inside any rolling streak window after which auto-reload gives up. */
const CRASH_RELOAD_MAX_STREAK = 3
const CRASH_RELOAD_DELAY_MS = 1_000

export type RendererCrashReloadGuard = {
  /** Schedules the reload unless the exit was clean or the window is going away. */
  onCrash: (details: RenderProcessGoneDetails, windowGoingAway: boolean) => boolean
  /** A finished load starts its stable-survival clock; it never resets the budget by itself. */
  onLoad: () => void
  dispose: () => void
}

export function createRendererCrashReloadGuard(args: {
  isWindowClosing: () => boolean
  /** The window's canonical load path (loads the right URL and runs load observers). */
  reloadMainWindow: () => void
  /** Marks the coming reload expected, so close guards treat it as intentional. */
  markReloadExpected: () => void
  log: (message: string, details?: unknown) => void
}): RendererCrashReloadGuard {
  /** Crash timestamps inside the rolling streak window, oldest first. */
  let crashTimes: number[] = []
  let lastLoadAt: number | null = null
  let timer: NodeJS.Timeout | undefined

  const giveUp = (reason: string, details: RenderProcessGoneDetails): boolean => {
    args.log(`[window] Renderer ${details.reason}: ${reason}; not reloading`)
    return false
  }

  return {
    onCrash(details, windowGoingAway) {
      // macOS close teardown reports the renderer as killed/SIGKILL; that is not a crash.
      if (details.reason === 'clean-exit' || windowGoingAway || args.isWindowClosing()) {
        return false
      }
      const now = Date.now()
      // Only a load that stayed up a while proves the renderer recovered: its crash starts a
      // fresh window. Any earlier crash ends that load's chance to ever prove stability, so
      // its timestamp is consumed at once — a load that died before the stable period must
      // never be re-judged stable by a later crash crossing the threshold.
      if (lastLoadAt !== null && now - lastLoadAt >= CRASH_RELOAD_STABLE_LOAD_MS) {
        crashTimes = []
      }
      lastLoadAt = null
      // True rolling window: expire crashes older than the window, then count this one, so no
      // 60-second span ever admits more reloads than the streak maximum — not even by the
      // window boundary rolling an exhausted budget back open mid-span.
      crashTimes = crashTimes.filter((crashedAt) => now - crashedAt < CRASH_RELOAD_STREAK_WINDOW_MS)
      crashTimes.push(now)
      if (crashTimes.length > CRASH_RELOAD_MAX_STREAK) {
        // A crash scheduled before the budget ran out must not fire after giving up.
        clearTimeout(timer)
        timer = undefined
        return giveUp('it crashed again without a stable load', details)
      }
      clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        if (args.isWindowClosing()) {
          return
        }
        args.markReloadExpected()
        args.log(`[window] Renderer ${details.reason}; reloading the window`)
        args.reloadMainWindow()
      }, CRASH_RELOAD_DELAY_MS)
      timer.unref?.()
      return true
    },
    onLoad() {
      // A finished load proves nothing on its own (it may die on boot); recovery is judged
      // from how long this load survived when the next crash comes in.
      lastLoadAt = Date.now()
    },
    dispose() {
      clearTimeout(timer)
      timer = undefined
    }
  }
}
