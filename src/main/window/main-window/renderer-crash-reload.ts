// Minimal local auto-reload after the main window's renderer crashes: the deleted
// renderer-recovery chain's one user-visible behavior kept, without its cloud crash reporting.
// Reloads are bounded, so a renderer that dies on boot cannot loop the window forever.
import type { RenderProcessGoneDetails } from 'electron'

/** How long one crash-free load keeps the streak reset. */
const CRASH_RELOAD_STREAK_WINDOW_MS = 60_000
/** Consecutive crashes within the window after which auto-reload gives up. */
const CRASH_RELOAD_MAX_STREAK = 3
const CRASH_RELOAD_DELAY_MS = 1_000

export type RendererCrashReloadGuard = {
  /** Schedules the reload unless the exit was clean or the window is going away. */
  onCrash: (details: RenderProcessGoneDetails, windowGoingAway: boolean) => boolean
  /** A finished load proves the renderer came back: the streak restarts. */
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
      streak += 1
      if (streak > CRASH_RELOAD_MAX_STREAK) {
        return giveUp('it crashed again without a clean load', details)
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
      streak = 0
      firstCrashAt = 0
    },
    dispose() {
      clearTimeout(timer)
      timer = undefined
    }
  }
}
