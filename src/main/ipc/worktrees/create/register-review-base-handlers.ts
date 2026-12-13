import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../../lazy-ipc-handle-group'
import type { GitHubPrStartPoint, GitPushTarget } from '../../../../shared/worktree/types'
import type { WorktreeIpcContext } from '../worktree-ipc-context'

export function registerReviewBaseHandlers(
  context: WorktreeIpcContext,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  const { runtime } = context

  ipc.handle(
    'worktrees:resolvePrBase',
    async (): Promise<GitHubPrStartPoint | { error: string }> => ({
      error: 'GitHub pull request base resolution is not available in this build.'
    })
  )

  ipc.handle(
    'worktrees:resolveMrBase',
    async (
      _event,
      args: {
        repoId: string
        mrIid: number
        sourceBranch?: string
        targetBranch?: string
        isCrossRepository?: boolean
        /** The user creating from the MR: it may start a stopped WSL distro. */
        wakeWslDistro?: boolean
      }
    ): Promise<
      | { baseBranch: string; compareBaseRef?: string; pushTarget?: GitPushTarget }
      | { error: string }
    > => {
      return runtime.resolveManagedMrBase({
        repoSelector: `id:${args.repoId}`,
        mrIid: args.mrIid,
        sourceBranch: args.sourceBranch,
        targetBranch: args.targetBranch,
        isCrossRepository: args.isCrossRepository,
        wakeWslDistro: args.wakeWslDistro
      })
    }
  )
}
