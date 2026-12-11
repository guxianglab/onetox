import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import { resolveQualifiedFolderWorkspaceResult } from '../../../../shared/folder-workspaces/folder-workspace-execution-host'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import {
  getConnectionExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { splitWorktreeIdForFilesystem } from '../../../../shared/worktree/id'
import { readWorktreeMetaForHost } from '../../../persistence/host-qualified-worktree-meta'
import path from 'node:path'
import type { Store } from '../../../persistence/loading-store/store'
import { parseWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import {
  resolveTerminalStartupCwdForWorkspace,
  type TerminalStartupCwdMissingDirFallback
} from '../../../../shared/shell/launch/terminal-startup-cwd'
import {
  assertFolderWorkspacePathUsable,
  getFolderWorkspacePathStatus,
  getResolvedFolderWorkspacePathStatus
} from '../../../project-groups/folder-workspace-path-status'

/**
 * A new PTY needs a folder workspace whose folder still exists. Reattaching to a session the daemon
 * still runs is not a new PTY; the requested folder counts too: a terminal from anywhere that starts
 * there (a floating terminal, a `--cwd`).
 */
export function assertWorkspaceAcceptsNewPty(
  store: Store | undefined,
  worktreeId: string | undefined,
  _sessionId?: string,
  _cwd?: string,
  passiveWslRestore?: boolean,
  connectionId?: string | null
): Promise<void> | void {
  // A teammate's own workspace runs in its Home's folder.
  worktreeId = worktreeId && physicalWorkspaceOf(worktreeId)
  return assertFolderWorkspacePtyPathUsable(store, worktreeId, passiveWslRestore, connectionId)
}

/** The cwd, a repo worktree's path, or a folder workspace's folder: a reattach may carry no cwd. */
export function localPtySpawnCwd(args: {
  connectionId?: string | null
  cwd?: string
}): string | undefined {
  return args.connectionId ? undefined : args.cwd
}

export function assertFolderWorkspacePtyPathUsable(
  store: Store | undefined,
  worktreeId: string | undefined,
  _passiveWslRestore = false,
  connectionId?: string | null
): Promise<void> | void {
  const workspaceScope = typeof worktreeId === 'string' ? parseWorkspaceKey(worktreeId) : null
  if (!store || workspaceScope?.type !== 'folder') {
    return
  }
  const selected = resolveSpawnFolder(store, workspaceScope.folderWorkspaceId, connectionId)
  if (selected.kind === 'missing') {
    throw new Error('folder_workspace_path_scope_not_found')
  }
  if (selected.kind !== 'selected') {
    return getFolderWorkspacePathStatus(store, {
      scope: 'folder-workspace',
      folderWorkspaceId: workspaceScope.folderWorkspaceId
    }).then(assertFolderWorkspacePathUsable)
  }
  return checkFolderWorkspacePtyPath(selected.value.workspace, selected.value.hostId)
}

async function checkFolderWorkspacePtyPath(
  workspace: Pick<FolderWorkspace, 'folderPath'>,
  hostId: ExecutionHostId
): Promise<void> {
  assertFolderWorkspacePathUsable(await getResolvedFolderWorkspacePathStatus(workspace, hostId))
}

export function resolvePtySpawnStartupCwd(
  store: Store | undefined,
  worktreeId: string | undefined,
  cwd: string | undefined,
  missingDirFallback?: TerminalStartupCwdMissingDirFallback,
  connectionId?: string | null
): string | undefined {
  let effectiveCwd = cwd
  if (!connectionId && store && worktreeId) {
    const meta = readWorktreeMetaForHost(store, worktreeId, LOCAL_EXECUTION_HOST_ID)
    if (meta?.taskFolderRoot) {
      const worktreeCheckoutPath = splitWorktreeIdForFilesystem(worktreeId)?.worktreePath
      if (
        !effectiveCwd ||
        (worktreeCheckoutPath && path.resolve(effectiveCwd) === path.resolve(worktreeCheckoutPath))
      ) {
        effectiveCwd = meta.taskFolderRoot
      }
    }
  }
  return resolveTerminalStartupCwdForWorkspace({
    workspaceId: worktreeId && physicalWorkspaceOf(worktreeId),
    requestedCwd: effectiveCwd,
    missingDirFallback,
    resolveFolderWorkspacePath: (folderWorkspaceId) =>
      store
        ? (() => {
            const result = resolveQualifiedFolderWorkspaceResult(
              {
                folderWorkspaces: store.getFolderWorkspaces(),
                projectGroups: store.getProjectGroups(),
                repos: store.getRepos()
              },
              folderWorkspaceId,
              getConnectionExecutionHostId(connectionId)
            )
            return result.kind === 'selected' ? result.value.workspace.folderPath : undefined
          })()
        : undefined
  })
}

function resolveSpawnFolder(store: Store, id: string, connectionId?: string | null) {
  return resolveQualifiedFolderWorkspaceResult(
    {
      folderWorkspaces: store.getFolderWorkspaces(),
      projectGroups: store.getProjectGroups(),
      repos: store.getRepos()
    },
    id,
    getConnectionExecutionHostId(connectionId)
  )
}
