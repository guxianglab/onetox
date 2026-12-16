import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'
import { hostedReviewSshConnectionId } from '../../../source-control/hosted-review-execution-host'
import type { ProjectRuntimeResolutionStore } from '../../../workspaces/execution-host/local-project-runtime-resolution'
import type { PRWatchRuntimeDeps } from './pr-watch-runtime'

/** The workspace facts a watch consumer read; GitHub watches are gone, so nothing reads them. */
type WatchedWorkspaceSource = {
  repoId: string
  repoPath: string
  repoKind: string
  connectionId: string | null
}

type WorkspaceSourcesRuntime = {
  resolveRuntimeFileTarget(selector: string): Promise<{
    worktree: { repoId: string; path: string; git: { branch: string } }
    executionHostId: ExecutionHostId
  }>
  store: () => ProjectRuntimeResolutionStore & { getRepo(repoId: string): Repo | undefined }
}

function repoSource(repo: Repo, executionHostId: ExecutionHostId): WatchedWorkspaceSource {
  return {
    repoId: repo.id,
    repoPath: repo.path,
    repoKind: repo.kind ?? 'git',
    connectionId: hostedReviewSshConnectionId(executionHostId)
  }
}

/** A chat's checkout, for the host's CI-line watches. */
export function prWatchWorkspaceSources(
  runtime: WorkspaceSourcesRuntime
): Pick<PRWatchRuntimeDeps, 'resolveWorkspace'> {
  return {
    resolveWorkspace: async (workspaceId) => {
      const { worktree, executionHostId } = await runtime.resolveRuntimeFileTarget(
        `id:${workspaceId}`
      )
      const repo = runtime.store().getRepo(worktree.repoId)
      const branch = worktree.git.branch.replace(/^refs\/heads\//u, '')
      if (repo?.kind === 'folder') {
        return 'not-git'
      }
      // A detached checkout stays usable: pushes name their branch and created PRs their number.
      if (!repo) {
        return null
      }
      return { ...repoSource(repo, executionHostId), checkoutPath: worktree.path, branch }
    }
  }
}
