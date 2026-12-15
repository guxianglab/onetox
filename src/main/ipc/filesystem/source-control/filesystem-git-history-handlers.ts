import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../../lazy-ipc-handle-group'
import type {
  GitHistoryOptions,
  GitHistoryResult
} from '../../../../shared/git/history/git-history-types'
import { getHistory, getHistoryRefs } from '../../../git/source-control/history'
import type { GitBlameResult } from '../../../../shared/git/blame/git-blame-types'
import { getBlame } from '../../../git/source-control/blame/git-blame-read'
import { validateGitRelativeFilePath } from '../../../filesystem/local-file-io/filesystem-path-containment'
import { requireReachableGitRouteForLegacyConnectionId } from '../../../providers/execution-host-provider-dispatch'
import { readRegisteredWorktreeGit } from './registered-worktree-git-read'
import type { FilesystemHandlerContext } from '../filesystem-handler-context'

export function registerFilesystemGitHistoryHandlers(
  { store }: FilesystemHandlerContext,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle(
    'git:refs',
    async (_event, args: { worktreePath: string; connectionId?: string; query?: string }) => {
      requireReachableGitRouteForLegacyConnectionId(args.connectionId)
      return readRegisteredWorktreeGit(store, args.worktreePath, (worktreePath, gitOptions) =>
        getHistoryRefs(worktreePath, args.query, gitOptions)
      )
    }
  )

  ipc.handle(
    'git:history',
    async (
      _event,
      args: {
        worktreePath: string
        connectionId?: string
      } & GitHistoryOptions
    ): Promise<GitHistoryResult> => {
      const options: GitHistoryOptions = {
        limit: args.limit,
        baseRef: args.baseRef,
        branchOnly: args.branchOnly,
        branchListOnly: args.branchListOnly,
        refs: args.refs,
        historyToken: args.historyToken,
        skip: args.skip
      }
      requireReachableGitRouteForLegacyConnectionId(args.connectionId)
      return readRegisteredWorktreeGit(store, args.worktreePath, (worktreePath, gitOptions) =>
        getHistory(worktreePath, { ...options, ...gitOptions })
      )
    }
  )

  ipc.handle(
    'git:blame',
    async (
      _event,
      args: {
        worktreePath: string
        filePath: string
        knownHeadOid?: string
        connectionId?: string
      }
    ): Promise<GitBlameResult> => {
      requireReachableGitRouteForLegacyConnectionId(args.connectionId)
      return readRegisteredWorktreeGit(store, args.worktreePath, (worktreePath, gitOptions) =>
        getBlame(
          worktreePath,
          validateGitRelativeFilePath(worktreePath, args.filePath),
          gitOptions,
          args.knownHeadOid
        )
      )
    }
  )
}
