import type { Store } from '../../../persistence/loading-store/store'
import type { LocalProjectWorktreeGitOptions } from '../../../workspaces/execution-host/project-runtime-git-options'
import { resolveRegisteredWorktreePath } from '../../worktrees/removal/registered-worktree-roots-cache'
import { getLocalGitOptionsForRegisteredWorktree } from '../../worktrees/local-worktree-runtime-options'
import { findCompanionGitMember } from '../../../runtime/workspaces/task-folder/project-worktree-companion-actions'

/**
 * Resolves a registered worktree and runs its Git read. WSL gating is gone; the `wake` argument
 * is retained so callers keep their shape. `taskFolderWorktreeId` also admits a Git member
 * checkout recorded in that Task Folder workspace.
 */
export async function readWorktreeGitUnlessWslStopped<T>(
  store: Store,
  requestedPath: string,
  _wake: boolean | undefined,
  read: (worktreePath: string, gitOptions: LocalProjectWorktreeGitOptions) => Promise<T>,
  taskFolderWorktreeId?: string
): Promise<T> {
  const member = taskFolderWorktreeId
    ? findCompanionGitMember(store, taskFolderWorktreeId, requestedPath)
    : undefined
  const worktreePath = member
    ? member.checkoutPath
    : await resolveRegisteredWorktreePath(requestedPath, store)
  const gitOptions = getLocalGitOptionsForRegisteredWorktree(store, requestedPath, worktreePath)
  return read(worktreePath, gitOptions)
}

/** WSL wake distros are gone; callers use this only to decide a wake that no longer exists. */
export async function wslWakeDistrosForWorktree(
  _store: Store,
  _path: string
): Promise<string[]> {
  return []
}
