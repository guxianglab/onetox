import type { Store } from '../../../persistence/loading-store/store'
import type { LocalProjectWorktreeGitOptions } from '../../../workspaces/execution-host/project-runtime-git-options'
import { resolveRegisteredWorktreePath } from '../../worktrees/removal/registered-worktree-roots-cache'
import { getLocalGitOptionsForRegisteredWorktree } from '../../worktrees/local-worktree-runtime-options'
import { findCompanionGitMember } from '../../../runtime/workspaces/task-folder/project-worktree-companion-actions'

/**
 * Resolves a registered worktree and runs its Git read. `taskFolderWorktreeId` also admits a Git
 * member checkout recorded in that Task Folder workspace.
 */
export async function readRegisteredWorktreeGit<T>(
  store: Store,
  requestedPath: string,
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
