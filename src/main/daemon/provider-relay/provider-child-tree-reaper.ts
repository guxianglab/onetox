import type { ProviderChild } from '../../../provider-process/provider-child'
import {
  terminateDescendantSnapshotWithVerdict,
  type DescendantTreeVerdict
} from '../../../pty/process-retirement/pty-descendant-exit-verification'
import {
  captureDescendantSnapshot,
  type DescendantSnapshot
} from '../../../pty/process-retirement/pty-descendant-termination'
import { terminateWindowsProcessTree } from '../../../pty/process-retirement/windows-process-tree-kill'
import {
  createWindowsProcessTreeJudge,
  type WindowsProcessIdentity,
  type WindowsProcessTreeJobControls
} from '../../../windows/windows-process-tree-identity'
import { killProviderWriter } from '../../../provider-process/provider-process-teardown'
import { FORCED_EXIT_MS } from './provider-child-close-policy'

// Preserve observed exits and live descendants across later unreadable tables.
const TREE_VERDICT_TRUST: Record<DescendantTreeVerdict, number> = {
  unverifiable: 0,
  live: 1,
  exited: 2
}

type ReapableChild = Pick<ProviderChild, 'pid' | 'kill' | 'leaderExited'>

// A missing or exited root may have reparented descendants; its walk cannot prove an empty tree.
function admissibleTree(
  captured: DescendantSnapshot | null,
  exited: boolean
): DescendantSnapshot | null {
  if (!captured || exited) {
    return null
  }
  return captured.rootPgid === null || !captured.root ? null : captured
}

// Non-atomic scans may omit live rows; retain them, and let a fresher same-root row supersede a reused or setpgid PID.
function mergeRowsByPid<Row extends { pid: number }>(
  previous: readonly Row[],
  next: readonly Row[],
  sameIdentity: (previous: Row, next: Row) => boolean,
  previousBoundary: (row: Row) => number,
  nextBoundary: (row: Row) => number,
  refreshBoundary: number
): { rows: Row[]; capturedAtMsByPid?: Readonly<Record<string, number>> } | null {
  const merged = new Map<number, Row>()
  const capturedAtMsByPid: Record<string, number> = {}
  for (const row of previous) {
    const prior = merged.get(row.pid)
    if (prior && !sameIdentity(prior, row)) {
      return null
    }
    merged.set(row.pid, row)
    capturedAtMsByPid[String(row.pid)] = previousBoundary(row)
  }
  const seenInNext = new Map<number, Row>()
  for (const row of next) {
    const duplicate = seenInNext.get(row.pid)
    if (duplicate) {
      if (!sameIdentity(duplicate, row)) {
        return null
      }
      continue
    }
    seenInNext.set(row.pid, row)
    const prior = merged.get(row.pid)
    if (prior && !sameIdentity(prior, row)) {
      const boundary = nextBoundary(row)
      if (boundary < previousBoundary(prior)) {
        return null
      }
      capturedAtMsByPid[String(row.pid)] = boundary
    } else if (!prior) {
      capturedAtMsByPid[String(row.pid)] = nextBoundary(row)
    }
    merged.set(row.pid, row)
  }
  const boundaries = Object.values(capturedAtMsByPid)
  const needsBoundaryMap =
    new Set(boundaries).size > 1 || boundaries.some((boundary) => boundary !== refreshBoundary)
  return {
    rows: [...merged.values()],
    ...(needsBoundaryMap ? { capturedAtMsByPid } : {})
  }
}

function mergeDescendantSnapshots(
  previous: DescendantSnapshot,
  next: DescendantSnapshot
): DescendantSnapshot | null {
  if (previous.rootPgid !== next.rootPgid) {
    return null
  }
  // New root identity cannot validate rows retained without identity evidence.
  if (!previous.root || !next.root) {
    return null
  }
  if (previous.root.pid !== next.root.pid || previous.root.startedAt !== next.root.startedAt) {
    return null
  }
  const descendants = mergeRowsByPid(
    previous.descendants,
    next.descendants,
    (left, right) => left.pgid === right.pgid && left.startedAt === right.startedAt,
    (row) => previous.capturedAtMsByPid?.[String(row.pid)] ?? previous.capturedAtMs,
    (row) => next.capturedAtMsByPid?.[String(row.pid)] ?? next.capturedAtMs,
    next.capturedAtMs
  )
  if (!descendants) {
    return null
  }
  const { capturedAtMsByPid: _ignored, ...rest } = next
  return {
    ...rest,
    // Retained rows keep their first capture boundary; the scalar stays current for legacy consumers.
    descendants: descendants.rows,
    ...(descendants.capturedAtMsByPid ? { capturedAtMsByPid: descendants.capturedAtMsByPid } : {})
  }
}

/** Use Node's retained handle so unreadable tables cannot block root termination or target a recycled PID. */
function terminateRoot(child: Pick<ProviderChild, 'kill'>, exited: () => boolean): boolean {
  return exited() ? false : child.kill('SIGKILL')
}

export type ClaudeChildTreeReaperDeps = {
  site: string
  platform?: NodeJS.Platform
  supervised?: boolean
  /** Whether the root's exit has been observed; only a live root can be walked. */
  exited?: () => boolean
  captureDescendants?: (rootPid: number) => Promise<DescendantSnapshot | null>
  terminateDescendants?: (snapshot: DescendantSnapshot) => Promise<DescendantTreeVerdict>
  /** `taskkill /T /F` on the held root; true only when taskkill reports the tree terminated. */
  terminateWindowsTree?: (rootPid: number) => Promise<boolean>
  /** The root's exit. Given, the Windows tree is snapshotted before the first forced taskkill, so
   *  its exit stays provable after a failed taskkill or the root's exit. */
  windowsRootExit?: Promise<void>
  /** Controls for the relay's Windows kill-on-close job during forced tree verification. */
  windowsJob?: WindowsProcessTreeJobControls
  /** Root identity captured at spawn while its handle was held, for a late post-exit snapshot. */
  windowsRootIdentity?: WindowsProcessIdentity | null
  /** Upper bound recorded while the root handle still held its PID, before CloseHandle. */
  windowsRootHandleReleasedAtMs?: () => number | null
  log?: (event: string, details?: Record<string, unknown>) => void
}

export type ClaudeChildTreeReaper = {
  /** Capture before root exit reparents descendants; failed reads remain retryable while it lives. */
  capture(): Promise<void>
  /** Refresh a live root's snapshot at the close boundary; a failed refresh keeps the prior proof. */
  refresh?: () => Promise<void>
  /** Concurrent calls share one reap; later calls reverify the retained snapshot. */
  reap(): Promise<DescendantTreeVerdict>
  /** Latched evidence: POSIX observations, Windows taskkill reports or snapshot checks; unreadable tables cannot erase it. */
  readonly treeVerdict: DescendantTreeVerdict
  /** Once a reap reaches the live root, its later exit cannot count as voluntary. */
  readonly forcedReapAttempted: boolean
  readonly killDelivered?: boolean
  /** The root exited before any snapshot of its tree was taken, so no reap can ever observe it. */
  readonly treeUnobservable?: boolean
}

// Pipe children have no PTY job to sweep; only explicit tree verification can prove their exit.
export function createClaudeChildTreeReaper(
  child: ReapableChild,
  deps: ClaudeChildTreeReaperDeps
): ClaudeChildTreeReaper {
  const platform = deps.platform ?? process.platform
  const exited = (): boolean => child.leaderExited === true || deps.exited?.() === true
  // Windows reaches the tree through the held root instead, so it takes no descendant snapshot here.
  const snapshots = platform !== 'win32'
  const capture = deps.captureDescendants ?? captureDescendantSnapshot
  // undefined permits capture retries; null invalidates the snapshot after root exit or identity loss.
  let snapshot: DescendantSnapshot | null | undefined
  // A tree seen once has known members that group absence cannot vouch for, even if later discarded.
  let observed = false
  let capturing: Promise<void> | null = null
  let refreshing: Promise<void> | null = null
  let queuedRefresh: Promise<void> | null = null
  let inFlight: Promise<DescendantTreeVerdict> | null = null
  let treeVerdict: DescendantTreeVerdict = 'unverifiable'
  let forcedReapAttempted = false
  let killDelivered = false
  const windowsJudge = createWindowsProcessTreeJudge({
    site: deps.site,
    rootExit: deps.windowsRootExit,
    forcedExitMs: FORCED_EXIT_MS,
    exited,
    terminateTree:
      deps.terminateWindowsTree ??
      ((pid: number) => terminateWindowsProcessTree(pid, { site: deps.site })),
    terminateRoot: () => terminateRoot(child, exited),
    job: deps.windowsJob,
    rootIdentity: deps.windowsRootIdentity,
    rootHandleReleasedAtMs: deps.windowsRootHandleReleasedAtMs,
    log: deps.log,
    onKillDelivered: () => {
      killDelivered = true
    }
  })

  function captureOnce(): Promise<void> {
    if (!snapshots) {
      return Promise.resolve()
    }
    if (refreshing) {
      return refreshing.then(() => queuedRefresh ?? undefined)
    }
    if (snapshot !== undefined) {
      return Promise.resolve()
    }
    if (capturing) {
      return capturing.then(() => queuedRefresh ?? undefined)
    }
    const rootPid = child.pid
    if (!rootPid || exited()) {
      // Root exit reparents descendants, making a missing snapshot final.
      snapshot = exited() ? null : snapshot
      return Promise.resolve()
    }
    capturing = capture(rootPid)
      .catch(() => null)
      .then((captured) => {
        const rootExited = exited()
        const tree = admissibleTree(captured, rootExited)
        if (tree) {
          snapshot = tree
          observed = true
        } else if (rootExited) {
          snapshot = null
        } else {
          // Retry failed reads while the root lives; missing evidence cannot prove an empty tree.
          snapshot = undefined
        }
      })
      .finally(() => {
        capturing = null
      })
    return capturing
  }

  function startRefresh(): Promise<void> {
    const rootPid = child.pid
    if (exited() || !rootPid) {
      return Promise.resolve()
    }
    const operation = (async () => {
      const captured = await capture(rootPid).catch(() => null)
      if (exited()) {
        return
      }
      const tree = admissibleTree(captured, false)
      if (!tree) {
        return
      }
      if (snapshot === undefined) {
        snapshot = tree
        observed = true
        return
      }
      if (snapshot !== null) {
        // Identity loss invalidates descendant evidence; Node still owns the root handle.
        snapshot = mergeDescendantSnapshots(snapshot, tree)
      }
    })()
    refreshing = operation
    const clearRefreshing = (): void => {
      if (refreshing === operation) {
        refreshing = null
      }
    }
    void operation.then(clearRefreshing, clearRefreshing)
    return operation
  }

  function queueRefreshAfter(pending: Promise<void>): Promise<void> {
    if (queuedRefresh) {
      return queuedRefresh
    }
    const operation = pending.then(() => (exited() ? undefined : startRefresh()))
    queuedRefresh = operation
    const clearQueuedRefresh = (): void => {
      if (queuedRefresh === operation) {
        queuedRefresh = null
      }
    }
    void operation.then(clearQueuedRefresh, clearQueuedRefresh)
    return operation
  }

  async function refresh(): Promise<void> {
    if (!snapshots) {
      return
    }
    const pending = capturing ?? refreshing
    if (pending) {
      await queueRefreshAfter(pending)
      return
    }
    if (queuedRefresh) {
      await queuedRefresh
      return
    }
    try {
      await startRefresh()
    } catch {
      // A refresh is advisory; capture failures leave the prior proof intact.
    }
  }

  async function judgeTree(): Promise<DescendantTreeVerdict> {
    const killRoot = (): void => {
      if (!exited()) {
        killDelivered = killProviderWriter(child, snapshot ?? null, deps) || killDelivered
      }
    }
    const rootPid = child.pid
    if (!rootPid) {
      return exited() ? 'exited' : 'unverifiable'
    }
    if (!exited()) {
      forcedReapAttempted = true
    }
    if (!snapshots) {
      return windowsJudge.judge(rootPid)
    }
    await captureOnce()
    if (!snapshot) {
      killRoot()
      return 'unverifiable'
    }
    if (snapshot.descendants.length === 0) {
      // The live-root snapshot had no descendants to reverify.
      killRoot()
      return 'exited'
    }
    // Stopping the root leaves killed children as zombies on macOS; kill it so init can reap them.
    const verdictPromise = deps.terminateDescendants
      ? deps.terminateDescendants(snapshot)
      : terminateDescendantSnapshotWithVerdict(snapshot, {
          requireIdentityBeforeSignal: true
        })
    killRoot()
    return verdictPromise
  }

  return {
    capture: captureOnce,
    refresh,
    reap() {
      if (inFlight) {
        return inFlight
      }
      const attempt = judgeTree()
        .catch((): DescendantTreeVerdict => 'unverifiable')
        .then((verdict) => {
          treeVerdict =
            TREE_VERDICT_TRUST[verdict] > TREE_VERDICT_TRUST[treeVerdict] ? verdict : treeVerdict
          return verdict
        })
      inFlight = attempt
      void attempt.finally(() => {
        if (inFlight === attempt) {
          inFlight = null
        }
      })
      return attempt
    },
    get treeVerdict() {
      return treeVerdict
    },
    get killDelivered() {
      return killDelivered
    },
    get forcedReapAttempted() {
      return forcedReapAttempted
    },
    get treeUnobservable() {
      // Also before a post-exit capture records it: no capture of an exited root is ever admitted.
      return (snapshots ? !observed : windowsJudge.isUnobservable(child.pid)) && exited()
    }
  }
}
