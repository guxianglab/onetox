/** The route table behind project-runtime-git-router.ts: each local repo and worktree folder's Git. */
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../shared/execution-host/execution-host'
import type { Repo } from '../../../shared/repository/repo-types'
import { getRepoIdFromWorktreeId, splitWorktreeIdForFilesystem } from '../../../shared/worktree/id'

export type ProjectRuntimeGitRouterStore = {
  getRepos: () => Repo[]
  getAllWorktreeMeta: () => Record<string, unknown>
}

/** Every route runs Git on the Windows host now; `legacy` marked a pre-rollout split that no longer applies. */
export type Route = { root: string; wslDistro: string | undefined; legacy?: boolean }

export function buildProjectRuntimeGitRoutes(store: ProjectRuntimeGitRouterStore): Route[] {
  const localRepos = new Map(
    store
      .getRepos()
      .filter((repo) => getRepoExecutionHostId(repo) === LOCAL_EXECUTION_HOST_ID)
      .map((repo) => [repo.id, repo])
  )
  const routes: Route[] = []
  for (const repo of localRepos.values()) {
    routes.push({ root: normalizeRuntimePathForComparison(repo.path), wslDistro: undefined })
  }
  const allMeta = store.getAllWorktreeMeta()
  for (const worktreeId in allMeta) {
    if (!Object.hasOwn(allMeta, worktreeId)) {
      continue
    }
    const repoId = getRepoIdFromWorktreeId(worktreeId)
    const parsed = localRepos.has(repoId) ? splitWorktreeIdForFilesystem(worktreeId) : null
    if (parsed) {
      routes.push({
        root: normalizeRuntimePathForComparison(parsed.worktreePath),
        wslDistro: undefined
      })
    }
  }
  // Longest first, so a worktree nested in another project's folder takes its own route.
  return routes.sort((left, right) => right.root.length - left.root.length)
}
