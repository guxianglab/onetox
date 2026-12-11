/** Why a Git command runs; diagnostics-only context left after observability tracing was removed. */
export type GitOperationCause = {
  family: 'catalog' | 'refs' | 'status' | 'fetch' | 'setup' | 'cleanup'
  reason:
    | 'desktop-catalog'
    | 'runtime-catalog'
    | 'worktree-scan'
    | 'creation-base-refresh'
    | 'branch-search'
    | 'branch-snapshot'
    | 'tracked-upstream'
    | 'remote-probe'
    | 'status-read'
    | 'remote-fetch'
    | 'base-refresh'
    | 'conflict-preview'
    | 'setup-runner'
    | 'cleanup-scan'
    | 'cleanup-runner'
    | 'branch-merged-check'
    | 'at-risk-files'
  cache: 'miss' | 'expired' | 'refresh' | 'bypass-signal' | 'uncached'
}

/** Runs the command; the cause stays part of the call sites' contract. */
export function withRepositoryGitCause<T>(
  _repoPath: string,
  _options: { wslDistro?: string },
  _cause: GitOperationCause,
  run: () => Promise<T>
): Promise<T> {
  return run()
}
