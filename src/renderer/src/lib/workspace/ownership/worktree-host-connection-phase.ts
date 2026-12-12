import { shallow } from 'zustand/shallow'
import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import '@/lib/workspace/ownership/connection-context'
import { getConnectionIdFromState } from '@/lib/workspace/ownership/connection-owner-resolution'
import { runtimeEnvironmentIdUnlessTwin } from '@/lib/workspace/ownership/resolve-owner'
import type { SshConnectionStatus } from '../../../../../shared/remote-runtime/ssh/ssh-types'
import { isRuntimeOwnedSshTargetId } from '../../../../../shared/execution-host/execution-host'
import { getOrcadSshDeployment } from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { isConnectedRuntimeHostState } from '../../../../../shared/remote-runtime/host-status/runtime-host-connection-state'
import { runtimeHostConnectionStateForEntry } from '@/runtime/hosts/connections/runtime-host-connection-state'

/**
 * `local`: no remote target this client reaches for the worktree — a local workspace, a
 * runtime-owned target, or an owner that has not resolved yet.
 * `unverifiable`: the owning runtime is unreachable or has not published its state, so this
 * client cannot see the target — not evidence that it is down.
 */
export type WorktreeHostConnectionPhase =
  | 'local'
  | 'connecting'
  | 'connected'
  | 'unavailable'
  | 'unverifiable'

export type WorktreeHostConnection = {
  phase: WorktreeHostConnectionPhase
  targetId: string | null
  /** The remote runtime whose state owns the target; null for this client's own. */
  environmentId: string | null
  /**
   * The status as published, before `phase` reads an undialed startup target as connecting.
   * Surfaces that name the status itself (the terminal's reconnect overlay) read this; null
   * when local or unverifiable.
   */
  publishedStatus: SshConnectionStatus | null
  /** Names the live connection: null unless connected, and new on every reconnect. */
  connectedEpoch: string | null
}

const LOCAL_HOST_CONNECTION: WorktreeHostConnection = {
  phase: 'local',
  targetId: null,
  environmentId: null,
  publishedStatus: null,
  connectedEpoch: null
}

/** The shared signal for a caller that already resolved the worktree's connection id. */
export function resolveWorktreeHostConnection(
  state: AppState,
  _statuses: RuntimeStatuses,
  worktreeId: string | null,
  targetId: string | null | undefined,
  environmentIdOverride?: string | null
): WorktreeHostConnection {
  if (!targetId || isRuntimeOwnedSshTargetId(targetId)) {
    return LOCAL_HOST_CONNECTION
  }
  // Directly dialed remote targets no longer exist; a leftover id stays unverifiable, not down.
  return {
    phase: 'unverifiable',
    targetId,
    environmentId:
      environmentIdOverride === undefined
        ? runtimeEnvironmentIdUnlessTwin(state, worktreeId)
        : environmentIdOverride,
    publishedStatus: null,
    connectedEpoch: null
  }
}

/**
 * The one reading of a worktree's host connection that every pane shares, derived from the
 * published owner state. Panes must not re-derive status or reconnect identity themselves.
 */
export function selectWorktreeHostConnectionPhase(
  state: AppState,
  statuses: RuntimeStatuses,
  worktreeId: string | null
): WorktreeHostConnection {
  if (!worktreeId) {
    return LOCAL_HOST_CONNECTION
  }
  return resolveWorktreeHostConnection(
    state,
    statuses,
    worktreeId,
    getConnectionIdFromState(state, worktreeId)
  )
}

/**
 * The connection this client's browser route rides. A recipe VM's target publishes no dial
 * state, but its server's tunnel runs over that same connection, so the server's state stands in.
 */
export function resolveBrowserRouteHostConnection(
  state: AppState,
  statuses: RuntimeStatuses,
  worktreeId: string | null,
  targetId: string | null
): WorktreeHostConnection {
  if (!targetId || !isRuntimeOwnedSshTargetId(targetId)) {
    return resolveWorktreeHostConnection(state, statuses, worktreeId, targetId, null)
  }
  const environmentId = state.runtimeEnvironments?.find(
    (environment) => getOrcadSshDeployment(environment)?.sshTargetId === targetId
  )?.id
  if (!environmentId) {
    return LOCAL_HOST_CONNECTION
  }
  const entry = statuses.get(environmentId)
  const hostState = runtimeHostConnectionStateForEntry(entry)
  const connected = isConnectedRuntimeHostState(hostState)
  // Only a live dial waits; lost or never-attempted contact settles so the route card offers recovery.
  return {
    phase: connected
      ? 'connected'
      : entry && hostState === 'checking'
        ? 'connecting'
        : 'unavailable',
    targetId,
    environmentId: null,
    publishedStatus: null,
    connectedEpoch: connected
      ? `${targetId}:${entry?.connectionGeneration ?? ''}:${entry?.hostContactEpoch ?? ''}`
      : null
  }
}

export function useWorktreeHostConnection(
  worktreeId: string | null,
  browserRouteTargetId?: string | null
): WorktreeHostConnection {
  return useAppStoreWithHostStatuses(
    (state, statuses) =>
      browserRouteTargetId === undefined
        ? selectWorktreeHostConnectionPhase(state, statuses, worktreeId)
        : resolveBrowserRouteHostConnection(state, statuses, worktreeId, browserRouteTargetId),
    shallow
  )
}
