import { ipcMain } from 'electron'
import {
  getGitDiffEncodingOptions,
  type GitDiffEncodingOptions
} from '../../../../shared/git/diff/git-diff-encoding'
import type { IpcHandleRegistrar } from '../../lazy-ipc-handle-group'
import type { GitDiffResult } from '../../../../shared/git/diff/git-diff-compare-types'
import { getBranchDiff } from '../../../git/source-control/comparisons/branch-diff'
import { getCommitDiff } from '../../../git/source-control/comparisons/commit-diff'
import {
  validateFullGitObjectId,
  validateGitRelativeFilePath
} from '../../../filesystem/local-file-io/filesystem-path-containment'
import type { FilesystemHandlerContext } from '../filesystem-handler-context'
import { requireReachableGitRouteForLegacyConnectionId } from '../../../providers/execution-host-provider-dispatch'
import { readRegisteredWorktreeGit } from './registered-worktree-git-read'

export function registerFilesystemGitDiffHandlers(
  context: FilesystemHandlerContext,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  const { store } = context
  ipc.handle(
    'git:branchDiff',
    async (
      _event,
      args: {
        worktreePath: string
        compare: {
          baseRef: string
          baseOid: string
          headOid: string
          mergeBase: string
        }
        filePath: string
        oldPath?: string
        encoding?: GitDiffEncodingOptions
        connectionId?: string
      }
    ): Promise<GitDiffResult> => {
      requireReachableGitRouteForLegacyConnectionId(args.connectionId)
      return readRegisteredWorktreeGit(store, args.worktreePath, (worktreePath, gitOptions) =>
        getBranchDiff(
          worktreePath,
          {
            mergeBase: args.compare.mergeBase,
            headOid: args.compare.headOid,
            filePath: validateGitRelativeFilePath(worktreePath, args.filePath),
            oldPath: args.oldPath
              ? validateGitRelativeFilePath(worktreePath, args.oldPath)
              : undefined
          },
          {
            ...gitOptions,
            admissionTier: 'interactive',
            ...getGitDiffEncodingOptions(
              args.encoding?.fileEncoding,
              args.encoding?.guessFileEncoding
            )
          }
        )
      )
    }
  )

  ipc.handle(
    'git:commitDiff',
    async (
      _event,
      args: {
        worktreePath: string
        commitOid: string
        parentOid?: string | null
        filePath: string
        oldPath?: string
        encoding?: GitDiffEncodingOptions
        connectionId?: string
      }
    ): Promise<GitDiffResult> => {
      const commitOid = validateFullGitObjectId(args.commitOid, 'commitOid')
      const parentOid = args.parentOid ? validateFullGitObjectId(args.parentOid, 'parentOid') : null
      requireReachableGitRouteForLegacyConnectionId(args.connectionId)
      return readRegisteredWorktreeGit(store, args.worktreePath, (worktreePath, gitOptions) =>
        getCommitDiff(
          worktreePath,
          {
            commitOid,
            parentOid,
            filePath: validateGitRelativeFilePath(worktreePath, args.filePath),
            oldPath: args.oldPath
              ? validateGitRelativeFilePath(worktreePath, args.oldPath)
              : undefined
          },
          {
            ...gitOptions,
            admissionTier: 'interactive',
            ...getGitDiffEncodingOptions(
              args.encoding?.fileEncoding,
              args.encoding?.guessFileEncoding
            )
          }
        )
      )
    }
  )
}
