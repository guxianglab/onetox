import { splitWorktreeIdForFilesystem } from '../../../../shared/worktree/id'
import { isWindowsAbsolutePathLike } from '../../../../shared/file-access/cross-platform-path'
import type { RuntimePtyWorktreeRecord } from '../records/runtime-terminal-state-records'

/** Use the PTY transport host: WSL ingests through Windows ConPTY. */
export function resolvePtyWriteHostPlatform(
  pty: Pick<RuntimePtyWorktreeRecord, 'worktreeId'> | undefined
): NodeJS.Platform {
  // Trust the worktree path flavor, as getAgentLaunchPlatformForRepo does.
  const worktreePath = pty ? splitWorktreeIdForFilesystem(pty.worktreeId)?.worktreePath : null
  return worktreePath && isWindowsAbsolutePathLike(worktreePath) ? 'win32' : 'linux'
}
