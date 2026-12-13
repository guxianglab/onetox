// Minimal local auto-reload after the main window's renderer crashes: the deleted
// renderer-recovery chain's one user-visible behavior kept, without its cloud crash reporting.
// Reloads are bounded, so a renderer that dies on boot cannot loop the window forever.
import type { RenderProcessGoneDetails } from 'electron'

/** How long one crash-free load keeps the streak reset. */
const CRASH_RELOAD_STREAK_WINDOW_MS = 60_000
/** How long a load must survive before it alone proves recovery and restarts the budget. */
const CRASH_RELOAD_STABLE_LOAD_MS = 30_000
/** Consecutive crashes within the window after which auto-reload gives up. */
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
  let streak = 0
  let firstCrashAt = 0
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
      if (now - firstCrashAt > CRASH_RELOAD_STREAK_WINDOW_MS) {
        streak = 0
        firstCrashAt = now
      }
      // Only a load that stayed up a while proves the renderer recovered. A load that dies
      // right after finishing never resets the budget, so a load-crash loop exhausts it and
      // the reloads actually stop instead of looping the window forever.
      if (lastLoadAt !== null && now - lastLoadAt >= CRASH_RELOAD_STABLE_LOAD_MS) {
        streak = 0
        firstCrashAt = now
        // One stable load buys exactly one fresh streak: consume its timestamp so later
        // reloads that crash before finishing their next load cannot spend it again.
        lastLoadAt = null
      }
      streak += 1
      if (streak > CRASH_RELOAD_MAX_STREAK) {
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
