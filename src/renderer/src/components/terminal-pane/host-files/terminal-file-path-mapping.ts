import { useAppStore } from '@/store/index'
import { getConnectionId } from '@/lib/workspace/ownership/connection-context'
import { resolveWorktreeOperationRouteResult } from '@/lib/workspace/ownership/worktree-operation-route'
import {
  buildWorkspaceFileContext,
  canClientOsOpenWorkspaceFile
} from '@/runtime/files/workspace-file-host-routing'
import { getRuntimeTargetForWorktreeOwner } from '@/lib/files/access/file-owner-runtime-target'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import { msysDrivePathToWindows } from '../../../../../shared/file-access/cross-platform-path'
import { terminalFileSourceHost } from '../links/files/terminal-worktree-path-link'

export type TerminalFileContext = RuntimeFileOperationArgs & {
  /** False when no single owner names the terminal's host; file operations must refuse, not go local. */
  sourceHostResolved: boolean
}

export function shouldOpenTerminalFileWithSystemDefault(fileContext: TerminalFileContext): boolean {
  // Why: an unresolved owner has no connectionId either, which would otherwise read as local.
  return fileContext.sourceHostResolved && canClientOsOpenWorkspaceFile(fileContext)
}

// Why its own module: resolving a link's host path must not load the open flow (worktree activation).
export function getTerminalFileContext(
  worktreeId: string,
  worktreePath: string,
  runtimeEnvironmentId?: string | null
): TerminalFileContext {
  const state = useAppStore.getState()
  if (
    runtimeEnvironmentId === undefined &&
    worktreeId &&
    !getRuntimeTargetForWorktreeOwner(state, worktreeId)
  ) {
    // Why: rows disagree on the owner; the local target is a placeholder every caller refuses.
    return {
      target: { kind: 'local' },
      worktreeId,
      worktreePath,
      sourceHostResolved: false
    }
  }
  const context = buildWorkspaceFileContext(worktreeId, worktreePath, runtimeEnvironmentId)
  const sourceHost = terminalFileSourceHost(state, context)
  if (!sourceHost) {
    // Connection lookup ignores detected rows; its null cannot turn ambiguous ownership into local access.
    const ambiguous =
      Boolean(worktreeId) &&
      resolveWorktreeOperationRouteResult(state, worktreeId).kind === 'ambiguous'
    return {
      ...context,
      sourceHostResolved: !ambiguous && getConnectionId(worktreeId || null) === null
    }
  }
  // Shared IDs can hide connectionId, but the resolved host never names an ssh target in this build.
  return { ...context, sourceHostResolved: true }
}

/** The WSL distro the pane's runtime names; blank or absent reads as none. */
export function terminalPathWslDistro(wslDistro?: string | null): string | null {
  return wslDistro?.trim() || null
}

// Why: Windows hosts' Git Bash prints `/c/...`; a bare `/c` stays literal so `cmd /c` never links to C:\.
export function mapTerminalFilePath(filePath: string, worktreePath: string): string {
  return /^[A-Za-z]:[\\/]/.test(worktreePath) && /^\/[A-Za-z]\/[^/]/.test(filePath)
    ? msysDrivePathToWindows(filePath)
    : filePath
}

// Remote-runtime POSIX paths must never be rewritten through the client’s WSL distro.
export function terminalLinkWslDistro(
  wslDistro: string | null | undefined,
  runtimeEnvironmentId: string | null | undefined
): string | null | undefined {
  return runtimeEnvironmentId ? null : wslDistro
}
