import type { Repo } from '../../../../shared/repository/repo-types'
import type { AppState } from '../types'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { getIndexedRepoMap as getCachedRepoMap } from './repository-catalog-index'

export type ActiveWorkspaceRepoState = Pick<
  AppState,
  'repos' | 'activeRepoId' | 'activeWorkspaceExecutionHostId'
>

// Cache host-filtered repo branch by repos/active host; unrelated writes must not rescan every repo.
const activeWorkspaceRepoCache = new WeakMap<AppState['repos'], Map<string, Repo | null>>()

function resolveRepoOnActiveWorkspaceHost(
  state: ActiveWorkspaceRepoState,
  repoId: string,
  activeWorkspaceExecutionHostId: ExecutionHostId
): Repo | null {
  const repoCandidates = state.repos.filter((candidate) => candidate.id === repoId)
  // Paired-hub repo/SSH-worktree mismatch recovery is gone with the `ssh:` variant; an exact
  // host match is the only acceptance.
  return (
    repoCandidates.find(
      (candidate) => getRepoExecutionHostId(candidate) === activeWorkspaceExecutionHostId
    ) ?? null
  )
}

export function selectRepoByIdForActiveWorkspace(
  state: ActiveWorkspaceRepoState,
  repoId: string | null
): Repo | null {
  if (!repoId) {
    return null
  }
  const repo = getCachedRepoMap(state.repos).get(repoId) ?? null
  const activeWorkspaceExecutionHostId = state.activeWorkspaceExecutionHostId
  if (repoId !== state.activeRepoId || !activeWorkspaceExecutionHostId) {
    return repo
  }
  // The branch below only fires for the active repo, so the host id fully keys it.
  let byHost = activeWorkspaceRepoCache.get(state.repos)
  if (!byHost) {
    byHost = new Map()
    activeWorkspaceRepoCache.set(state.repos, byHost)
  }
  const cacheKey = `${activeWorkspaceExecutionHostId}\u0000${repoId}`
  const cached = byHost.get(cacheKey)
  if (cached !== undefined) {
    return cached
  }
  const resolved = resolveRepoOnActiveWorkspaceHost(state, repoId, activeWorkspaceExecutionHostId)
  byHost.set(cacheKey, resolved)
  return resolved
}
