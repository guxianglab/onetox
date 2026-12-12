import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { runtimeHostConnectionStateForEntry } from '@/runtime/hosts/connections/runtime-host-connection-state'
import { isConnectedRuntimeHostState } from '../../../../../shared/remote-runtime/host-status/runtime-host-connection-state'
import { getRuntimeEnvironmentConnectionGeneration } from '@/store/slices/runtime-status/runtime-status-connection-generation'
import type { AppState } from '../../../store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'

export type RuntimeEnvironmentStoreSyncState = Pick<
  AppState,
  'runtimeEnvironments' | 'settings'
> & {
  runtimeStatusByEnvironmentId: RuntimeStatuses
}

export function pickRuntimeEnvironmentSyncState(
  state: AppState,
  statuses: RuntimeStatuses
): RuntimeEnvironmentStoreSyncState {
  return {
    runtimeEnvironments: state.runtimeEnvironments,
    settings: state.settings,
    runtimeStatusByEnvironmentId: statuses
  }
}

/** One call per publication; only a write touching these inputs builds the picked views. */
export function runtimeEnvironmentSyncWrites(
  handle: (
    state: RuntimeEnvironmentStoreSyncState,
    previous: RuntimeEnvironmentStoreSyncState
  ) => void
) {
  return (
    state: AppState,
    previous: AppState,
    statuses: RuntimeStatuses,
    previousStatuses: RuntimeStatuses
  ): void => {
    if (
      statuses === previousStatuses &&
      state.runtimeEnvironments === previous.runtimeEnvironments &&
      state.settings === previous.settings
    ) {
      return
    }
    handle(
      pickRuntimeEnvironmentSyncState(state, statuses),
      pickRuntimeEnvironmentSyncState(previous, previousStatuses)
    )
  }
}

function getActiveRuntimeEnvironmentId(state: RuntimeEnvironmentStoreSyncState): string | null {
  return state.settings?.activeRuntimeEnvironmentId?.trim() || null
}

export function getRuntimeClientEventEnvironmentIds(
  state: RuntimeEnvironmentStoreSyncState
): string[] {
  const ids = new Set<string>()
  const activeEnvironmentId = getActiveRuntimeEnvironmentId(state)
  if (activeEnvironmentId) {
    ids.add(activeEnvironmentId)
  }
  for (const environment of state.runtimeEnvironments ?? []) {
    if (isRuntimeHostStillInContact(state, environment.id)) {
      ids.add(environment.id)
    }
  }
  // A shared agent's host is in no paired-server row; its status says it is one.
  for (const [environmentId, entry] of state.runtimeStatusByEnvironmentId ?? []) {
    if (entry.snapshot?.sharedHost && isRuntimeHostStillInContact(state, environmentId)) {
      ids.add(environmentId)
    }
  }
  return [...ids]
}

/** Use transport evidence, not nullable probe status: unverifiable probes can coexist with live events and must not drop subscriptions (ssh-execution-boundary.md). */
function isRuntimeHostStillInContact(
  state: RuntimeEnvironmentStoreSyncState,
  environmentId: string
): boolean {
  return isConnectedRuntimeHostState(
    runtimeHostConnectionStateForEntry(state.runtimeStatusByEnvironmentId?.get(environmentId))
  )
}

export function getReachableRuntimeEnvironmentIds(
  state: RuntimeEnvironmentStoreSyncState
): string[] {
  const ids: string[] = []
  for (const environmentId of state.runtimeStatusByEnvironmentId?.keys() ?? []) {
    if (isRuntimeHostStillInContact(state, environmentId)) {
      ids.push(environmentId)
    }
  }
  return ids
}

export function canSkipRuntimeEnvironmentStoreSync(
  state: RuntimeEnvironmentStoreSyncState,
  previousState: RuntimeEnvironmentStoreSyncState
): boolean {
  return (
    state.runtimeEnvironments === previousState.runtimeEnvironments &&
    state.runtimeStatusByEnvironmentId === previousState.runtimeStatusByEnvironmentId &&
    getActiveRuntimeEnvironmentId(state) === getActiveRuntimeEnvironmentId(previousState)
  )
}

export function buildRuntimeClientEventEnvironmentKey(environmentIds: string[]): string {
  return [...new Set(environmentIds)]
    .sort()
    .map(
      (environmentId) =>
        `${environmentId}:${getRuntimeEnvironmentConnectionGeneration(environmentId)}:${getRuntimeEnvironmentRevision(environmentId) ?? 'unknown'}`
    )
    .join('\u0000')
}

function getNewlyConnectedRuntimeEnvironmentIds(
  previous: readonly string[],
  next: readonly string[]
): string[] {
  const known = new Set(previous)
  return [...new Set(next)].filter((environmentId) => !known.has(environmentId))
}

function getRuntimeProjectRefreshEnvironmentIds(args: {
  previousDesired: readonly string[]
  nextDesired: readonly string[]
  previousReachable: readonly string[]
  nextReachable: readonly string[]
}): string[] {
  return [
    ...new Set([
      ...getNewlyConnectedRuntimeEnvironmentIds(args.previousDesired, args.nextDesired),
      ...getNewlyConnectedRuntimeEnvironmentIds(args.previousReachable, args.nextReachable)
    ])
  ]
}

type RuntimeEnvironmentStoreSyncSubscriberDeps = {
  initialDesiredEnvironmentIds: string[]
  initialReachableEnvironmentIds: string[]
  buildEnvironmentKey: (environmentIds: string[]) => string
  getDesiredEnvironmentIds: (state: RuntimeEnvironmentStoreSyncState) => string[]
  getReachableEnvironmentIds: (state: RuntimeEnvironmentStoreSyncState) => string[]
  requestProjectRefresh: (environmentId: string) => void
  sync: (recoveryEnvironmentIds?: readonly string[]) => void
}

export type RuntimeEnvironmentStoreSyncSubscriber = (
  state: RuntimeEnvironmentStoreSyncState,
  previousState: RuntimeEnvironmentStoreSyncState
) => void

/** Gate subscription scans first by relevant slice references, then effective key, to avoid enumerating hosts on unrelated writes. */
export function createRuntimeEnvironmentStoreSyncSubscriber(
  deps: RuntimeEnvironmentStoreSyncSubscriberDeps
): RuntimeEnvironmentStoreSyncSubscriber {
  let desiredEnvironmentIds = deps.initialDesiredEnvironmentIds
  let desiredEnvironmentKey = deps.buildEnvironmentKey(desiredEnvironmentIds)
  let reachableEnvironmentIds = deps.initialReachableEnvironmentIds
  let reachableEnvironmentKey = deps.buildEnvironmentKey(reachableEnvironmentIds)
  let handlingStoreWrite = false

  return (state, previousState) => {
    if (handlingStoreWrite || canSkipRuntimeEnvironmentStoreSync(state, previousState)) {
      return
    }

    handlingStoreWrite = true
    try {
      const nextDesiredEnvironmentIds = deps.getDesiredEnvironmentIds(state)
      const nextReachableEnvironmentIds = deps.getReachableEnvironmentIds(state)
      const refreshEnvironmentIds = getRuntimeProjectRefreshEnvironmentIds({
        previousDesired: desiredEnvironmentIds,
        nextDesired: nextDesiredEnvironmentIds,
        previousReachable: reachableEnvironmentIds,
        nextReachable: nextReachableEnvironmentIds
      })

      desiredEnvironmentIds = nextDesiredEnvironmentIds
      reachableEnvironmentIds = nextReachableEnvironmentIds
      for (const environmentId of refreshEnvironmentIds) {
        deps.requestProjectRefresh(environmentId)
      }

      const nextDesiredEnvironmentKey = deps.buildEnvironmentKey(desiredEnvironmentIds)
      const nextReachableEnvironmentKey = deps.buildEnvironmentKey(reachableEnvironmentIds)
      if (
        nextDesiredEnvironmentKey === desiredEnvironmentKey &&
        nextReachableEnvironmentKey === reachableEnvironmentKey
      ) {
        return
      }
      desiredEnvironmentKey = nextDesiredEnvironmentKey
      reachableEnvironmentKey = nextReachableEnvironmentKey
      deps.sync(refreshEnvironmentIds)
    } finally {
      handlingStoreWrite = false
    }
  }
}

type RuntimeClientEventReplayInvalidationDeps = {
  refreshRuntimeStatus: () => void
  requestProjectRefresh: () => void
  sync: () => void
}

/** Tracked-bucket publication syncs via subscriber; empty/already-stale buckets need explicit sync. */
export function invalidateRuntimeClientEventReplay(
  deps: RuntimeClientEventReplayInvalidationDeps
): void {
  // Re-probe after reconnect or the host can stay visually disconnected while RPCs/terminals work.
  deps.refreshRuntimeStatus()
  deps.requestProjectRefresh()
  deps.sync()
}
