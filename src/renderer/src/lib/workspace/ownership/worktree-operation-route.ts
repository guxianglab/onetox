import type { AppState } from '@/store/types'
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { parseWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { getRepoIdFromWorktreeId } from '../../../../../shared/worktree/id'
import { teammateViewOperationRoute } from './fixed-workspace-operation-route'
import {
  findIndexedDetectedWorktrees,
  findIndexedWorktrees as findIndexedWorktreeOwners,
  hasIndexedDetectedWorktree,
  resolveIndexedWorktreeOwner
} from './worktree-runtime-owner-index'
import { resolveIndexedRepoOwner } from './repo-owner-index'
import { resolveExplicitWorktreeOperationRouteResult } from './worktree-operation-catalog-route'
import { onPairedWebClientHost } from '../../../app-shell/platform/paired-web-client-host'
import {
  findFolderWorkspaceOwner,
  getExecutionHostIdForFolderWorkspace,
  getRuntimeEnvironmentIdForFolderWorkspace,
  type FolderWorkspaceRuntimeOwnerState
} from './folder-workspace-runtime-owner'

export type WorktreeOperationRoute = {
  executionHostId: ExecutionHostId | null
  runtimeEnvironmentId: string | null
}

export type WorktreeOperationRouteResolution =
  | { kind: 'resolved'; route: WorktreeOperationRoute }
  | { kind: 'ambiguous' }
  | { kind: 'missing' }

export type WorktreeOperationOwnerRecord = {
  id: string
  repoId: string
  hostId?: ExecutionHostId
  runtimeOwnerEnvironmentId?: string
}

// settings/runtimeEnvironments come from FolderWorkspaceRuntimeOwnerState's legacy-owner base.
export type WorktreeOperationRouteState = Omit<FolderWorkspaceRuntimeOwnerState, 'repos'> & {
  repos?: readonly (Pick<AppState['repos'][number], 'id' | 'connectionId' | 'executionHostId'> &
    Partial<Pick<AppState['repos'][number], 'path' | 'projectGroupId'>>)[]
  worktreesByRepo?: Record<string, readonly WorktreeOperationOwnerRecord[]>
  detectedWorktreesByRepo?: Record<string, { worktrees: readonly WorktreeOperationOwnerRecord[] }>
  runtimeEnvironmentCatalogHydrated?: boolean
  removedRuntimeEnvironmentIds?: ReadonlySet<string>
}

/** Active host selection proves identity, not transport. An SSH target can be proxied by a paired HUB; recover its runtime from matching owner rows (#11346). */
function resolveActiveWorkspaceRouteResult(
  state: WorktreeOperationRouteState,
  worktreeId: string
): WorktreeOperationRouteResolution | null {
  const activeHost =
    state.activeWorktreeId === worktreeId
      ? parseExecutionHostId(state.activeWorkspaceExecutionHostId)
      : null
  return activeHost ? resolveSelectedHostRoute(state, worktreeId, activeHost) : null
}

/** Honor the caller’s host qualifier: repoId::path repeats across hosts, so host-blind destructive routing can delete a twin on another machine (STA-4343). */
export function resolveWorktreeOperationRouteResultForHost(
  state: WorktreeOperationRouteState,
  worktreeId: string,
  executionHostId: ExecutionHostId
): WorktreeOperationRouteResolution {
  const view = teammateViewOperationRoute(worktreeId)
  if (view) {
    return { kind: 'resolved', route: view }
  }
  const host = parseExecutionHostId(executionHostId)
  // Why: an unparseable qualifier is not evidence of an owner — fail closed.
  return host ? resolveSelectedHostRoute(state, worktreeId, host) : { kind: 'missing' }
}

/** Null adapter for callers unable to distinguish ambiguous/missing; keep fail-closed policy in the Result resolver. */
export function resolveWorktreeOperationRouteForHost(
  state: WorktreeOperationRouteState,
  worktreeId: string,
  executionHostId: ExecutionHostId
): WorktreeOperationRoute | null {
  const resolution = resolveWorktreeOperationRouteResultForHost(state, worktreeId, executionHostId)
  return resolution.kind === 'resolved' ? resolution.route : null
}

// Local selection proves identity; runtime selection carries its own environment id.
function resolveSelectedHostRoute(
  state: WorktreeOperationRouteState,
  _worktreeId: string,
  selectedHost: NonNullable<ReturnType<typeof parseExecutionHostId>>
): WorktreeOperationRouteResolution {
  if (selectedHost.kind === 'runtime') {
    return {
      kind: 'resolved',
      route: { executionHostId: selectedHost.id, runtimeEnvironmentId: selectedHost.environmentId }
    }
  }
  return {
    kind: 'resolved',
    route: onPairedWebClientHost(state, {
      executionHostId: selectedHost.id,
      runtimeEnvironmentId: null
    })
  }
}

/** Known owner hosts: multiple makes unqualified destructive routing ambiguous; none means legacy hydration lacks provenance. */
export function getWorktreeOperationOwnerHostIds(
  state: WorktreeOperationRouteState,
  worktreeId: string
): ExecutionHostId[] {
  const hostIds = new Set<ExecutionHostId>()
  for (const worktree of findIndexedWorktreeOwners(state.worktreesByRepo, worktreeId)) {
    const hostId = parseExecutionHostId(worktree.hostId)?.id
    if (hostId) {
      hostIds.add(hostId)
    }
  }
  for (const worktree of findIndexedDetectedWorktrees(state.detectedWorktreesByRepo, worktreeId)) {
    const hostId = parseExecutionHostId(worktree.hostId)?.id
    if (hostId) {
      hostIds.add(hostId)
    }
  }
  return [...hostIds]
}

/** Collapse ambiguous/missing to null for callers unable to act on either, preserving fail-closed behavior. */
export function resolveWorktreeOperationRoute(
  state: WorktreeOperationRouteState,
  worktreeId: string
): WorktreeOperationRoute | null {
  const resolution = resolveWorktreeOperationRouteResult(state, worktreeId)
  return resolution.kind === 'resolved' ? resolution.route : null
}

/** Prefer stamped identity over legacy hydration branches; unknown IDs fail closed because default-local can target the wrong machine. */
export function resolveWorktreeOperationRouteResult(
  state: WorktreeOperationRouteState,
  worktreeId: string
): WorktreeOperationRouteResolution {
  const resolution = resolveOwnerRouteResult(state, worktreeId)
  return resolution.kind === 'resolved'
    ? { kind: 'resolved', route: onPairedWebClientHost(state, resolution.route) }
    : resolution
}

function resolveOwnerRouteResult(
  state: WorktreeOperationRouteState,
  worktreeId: string
): WorktreeOperationRouteResolution {
  const view = teammateViewOperationRoute(worktreeId)
  if (view) {
    return { kind: 'resolved', route: view }
  }
  const activeResolution = resolveActiveWorkspaceRouteResult(state, worktreeId)
  if (activeResolution) {
    return activeResolution
  }
  // Folders never appear in worktree/repo catalogs; resolve their own records or local folders fail closed as unknown cross-host IDs (#10251).
  const workspaceScope = parseWorkspaceKey(worktreeId)
  if (workspaceScope?.type === 'folder') {
    return resolveFolderWorkspaceOperationRoute(state, workspaceScope.folderWorkspaceId)
  }
  const explicitResolution = resolveExplicitWorktreeOperationRouteResult(state, worktreeId)
  if (explicitResolution.kind !== 'missing') {
    return explicitResolution
  }

  const hasDetectedWorktree = hasIndexedDetectedWorktree(state.detectedWorktreesByRepo, worktreeId)
  const hasKnownWorktree =
    resolveIndexedWorktreeOwner(state.worktreesByRepo, worktreeId).kind !== 'missing' ||
    hasDetectedWorktree
  const repoId = getRepoIdFromWorktreeId(worktreeId)
  const hasKnownRepo = resolveIndexedRepoOwner(state.repos, repoId).kind !== 'missing'
  if (!hasKnownWorktree && !hasKnownRepo) {
    return { kind: 'missing' }
  }

  // Every server row is stamped on arrival; focus cannot make an unstamped row remote.
  const savedRuntimes = state.runtimeEnvironments
  // A listed/detected worktree backed by an unstamped repo proves local identity, matching folder routing despite unrelated saved runtimes (#16733). Stamped rows routed above; a repo alone proves no worktree exists (#16841).
  if (hasKnownWorktree && hasKnownRepo) {
    return {
      kind: 'resolved',
      route: { executionHostId: LOCAL_EXECUTION_HOST_ID, runtimeEnvironmentId: null }
    }
  }
  // Why: no saved runtime can publish a remote ownerless row; otherwise current detected presence affirms identity under the stamped-writer invariant.
  const mayBeLegacyLocal =
    savedRuntimes === undefined ||
    (state.runtimeEnvironmentCatalogHydrated === true &&
      (savedRuntimes.length === 0 || hasDetectedWorktree))
  return mayBeLegacyLocal
    ? {
        kind: 'resolved',
        route: { executionHostId: LOCAL_EXECUTION_HOST_ID, runtimeEnvironmentId: null }
      }
    : { kind: 'missing' }
}

/**
 * Folder workspaces have no repo or worktree rows, so they route off their own owner record
 * instead of the legacy hydration gates above.
 */
function resolveFolderWorkspaceOperationRoute(
  state: WorktreeOperationRouteState,
  folderWorkspaceId: string
): WorktreeOperationRouteResolution {
  if (!findFolderWorkspaceOwner(state, folderWorkspaceId)) {
    // Deleted/stale folder IDs fail closed like unknown worktrees.
    return { kind: 'missing' }
  }
  // A found folder proves identity; unrelated saved runtimes must not fail it closed (#10251).
  const executionHostId = getExecutionHostIdForFolderWorkspace(state, folderWorkspaceId)
  const parsedHost = parseExecutionHostId(executionHostId)
  return {
    kind: 'resolved',
    route: {
      executionHostId,
      runtimeEnvironmentId:
        parsedHost?.kind === 'runtime'
          ? parsedHost.environmentId
          : getRuntimeEnvironmentIdForFolderWorkspace(state, folderWorkspaceId, executionHostId)
    }
  }
}
