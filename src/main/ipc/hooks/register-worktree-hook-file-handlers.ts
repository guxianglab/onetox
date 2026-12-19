import { getLocalProjectWorktreeGitOptions } from '../../workspaces/execution-host/project-runtime-git-options'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import { isFolderRepo } from '../../../shared/repository/repo-kind'
import { joinWorktreeRelativePath } from '../../runtime/files/paths/runtime-relative-paths'
import {
  readIssueCommandUnlessWslStopped,
  writeIssueCommandUnlessWslStopped
} from '../../workspace-hooks/issue-command-file'
import { resolveRepoForExecutionHost } from '../worktrees/repo-host-ownership'
import type { WorktreeIpcContext } from '../worktrees/worktree-ipc-context'

/** Route private command overrides to the owning host without changing shared hook settings. */
export function registerWorktreeHookFileHandlers(
  context: Pick<WorktreeIpcContext, 'store'>,
  ipc: IpcHandleRegistrar
): void {
  const { store } = context

  ipc.handle(
    'hooks:readIssueCommand',
    async (
      _event,
      args: { repoId: string; hostId?: ExecutionHostId; markLocalUntracked?: boolean }
    ) => {
      const repo = resolveRepoForExecutionHost(store, args.repoId, args.hostId)
      if (!repo || isFolderRepo(repo)) {
        return {
          status: 'ok',
          localContent: null,
          sharedContent: null,
          effectiveContent: null,
          localFilePath: '',
          source: 'none' as const
        }
      }
      const connectionId = null
      if (connectionId) {
        return {
          status: 'error',
          localContent: null,
          sharedContent: null,
          effectiveContent: null,
          localFilePath: joinWorktreeRelativePath(repo.path, '.onetox/issue-command'),
          source: 'none' as const
        }
      }
      // Only the launch trust probe marks a local override as untracked (approval-free).
      const result = await readIssueCommandUnlessWslStopped(repo.path, {
        markLocalUntracked: args.markLocalUntracked,
        gitOptions: () => getLocalProjectWorktreeGitOptions(store, repo)
      })
      return result
    }
  )

  ipc.handle(
    'hooks:writeIssueCommand',
    async (_event, args: { repoId: string; content: string; hostId?: ExecutionHostId }) => {
      const repo = resolveRepoForExecutionHost(store, args.repoId, args.hostId)
      if (!repo || isFolderRepo(repo)) {
        return
      }
      await writeIssueCommandUnlessWslStopped(repo.path, args.content, () =>
        getLocalProjectWorktreeGitOptions(store, repo)
      )
    }
  )
}
