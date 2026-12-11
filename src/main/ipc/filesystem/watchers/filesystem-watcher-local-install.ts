import { stat } from 'node:fs/promises'
import {
  isUnavailablePathError,
  watchForPathAvailability
} from '../../../filesystem/path-availability-watch'
import { WATCHER_IGNORE_DIRS } from '../../../../shared/file-watch/watcher-ignore-dirs'
import type { WatchedRoot } from './filesystem-watcher-wsl'
import { WatcherChildCapacityError } from '../watcher-process/child-lifecycle/parcel-watcher-child-registry'
import {
  isWatcherCrashFuseFailure,
  isWatcherProcessFailure,
  WATCHER_ROOT_DELETED
} from '../watcher-process/parcel-watcher-process-failure'
import type {
  LocalWatcherInstallResult,
  LocalWatcherInstallToken
} from './filesystem-watcher-lifecycle-state'
import { watcherLifecycleState } from './filesystem-watcher-lifecycle-state'
import { createLocalWatcher, scheduleLocalBatchFlush } from './filesystem-watcher-local-events'
import {
  registerWatcherSenderCleanup,
  rememberUnwatchableRoot,
  retainLocalWatcherPhysicalFailure,
  trackDetachedLocalUnsubscribe
} from './filesystem-watcher-listener-lifecycle'
import { cancelLocalBatchFlush } from './filesystem-watcher-batch-control'
import {
  waitForWatcherCrashFuseCooldown,
  type WaitForLocalWatcherRetry
} from './filesystem-watcher-local-capacity'

export async function installLocalWatcher(
  rootKey: string,
  rootPath: string,
  _worktreePath: string,
  cancelToken: LocalWatcherInstallToken,
  scheduleRetry: (
    listeners: Map<number, Electron.WebContents>,
    waitForRetry?: WaitForLocalWatcherRetry
  ) => void
): Promise<LocalWatcherInstallResult> {
  const waitForRoot: WaitForLocalWatcherRetry = (retry) =>
    watchForPathAvailability(
      rootPath,
      () => void retry(),
      (stats) => stats.isDirectory()
    )
  let root: WatchedRoot
  try {
    try {
      const s = await stat(rootPath)
      if (!s.isDirectory()) {
        console.warn(`[filesystem-watcher] not a directory: ${rootKey}`)
        rememberUnwatchableRoot(rootKey)
        return 'unavailable'
      }
    } catch (error) {
      if (isUnavailablePathError(error)) {
        scheduleRetry(cancelToken.listeners, waitForRoot)
        return 'capacity'
      }
      console.warn(`[filesystem-watcher] cannot stat root: ${rootKey}`)
      rememberUnwatchableRoot(rootKey)
      return 'unavailable'
    }

    try {
      root = await createLocalWatcher(
        rootKey,
        rootPath,
        cancelToken.abortController.signal,
        (listeners, error) => {
          if (!watcherLifecycleState.localWatchersClosed) {
            if (error.message === WATCHER_ROOT_DELETED) {
              scheduleRetry(listeners, waitForRoot)
              return true
            }
            if (isWatcherCrashFuseFailure(error)) {
              scheduleRetry(listeners, waitForWatcherCrashFuseCooldown)
              return true
            }
          }
          return false
        }
      )
    } catch (error) {
      // Retain physical ownership if setup failed before the child proved exit.
      retainLocalWatcherPhysicalFailure(rootKey, error)
      if (cancelToken.cancelled) {
        if (isWatcherProcessFailure(error) && error.code === 'process_unavailable') {
          throw error
        }
        return 'cancelled'
      }
      // Capacity failures are retryable when a child exits, not permanently unwatchable roots.
      if (error instanceof WatcherChildCapacityError) {
        scheduleRetry(cancelToken.listeners)
        return 'capacity'
      }
      // Native subscribe can fail after the initial stat if the drive unmounts during setup.
      const rootUnavailable =
        (error instanceof Error && error.message === WATCHER_ROOT_DELETED) ||
        (isWatcherProcessFailure(error) &&
          error.code === 'subscribe_failed' &&
          (await stat(rootPath).then((s) => !s.isDirectory(), isUnavailablePathError)))
      if (cancelToken.cancelled) {
        return 'cancelled'
      }
      if (rootUnavailable) {
        scheduleRetry(cancelToken.listeners, waitForRoot)
        return 'capacity'
      }
      if (isWatcherCrashFuseFailure(error)) {
        scheduleRetry(cancelToken.listeners, waitForWatcherCrashFuseCooldown)
        return 'capacity'
      }
      rememberUnwatchableRoot(rootKey)
      return 'unavailable'
    }
  } finally {
    if (watcherLifecycleState.inFlightLocalInstalls.get(rootKey) === cancelToken) {
      watcherLifecycleState.inFlightLocalInstalls.delete(rootKey)
    }
  }

  const liveListeners = new Map(
    Array.from(cancelToken.listeners.entries()).filter(([, listener]) => !listener.isDestroyed())
  )
  if (cancelToken.cancelled || liveListeners.size === 0) {
    cancelLocalBatchFlush(root)
    void trackDetachedLocalUnsubscribe(rootKey, root)
    return 'cancelled'
  }

  root.listeners = liveListeners
  watcherLifecycleState.watchedRoots.set(rootKey, root)
  for (const listener of liveListeners.values()) {
    registerWatcherSenderCleanup(listener)
  }
  return 'installed'
}
