import { parseWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { findLocalFolderWorkspaceRuntimeRepo } from '../../../../../shared/folder-workspaces/folder-workspace-execution-host'
import { getIndexedWorktreeById } from '@/store/slices/worktrees/listing/worktree-catalog-index'
import {
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'
import type { AppState } from '@/store/types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { getProjectRuntimeFolder } from './local-folder-runtime-context'

export type LocalProjectRuntimeState = Pick<
  AppState,
  | 'activeRepoId'
  | 'activeWorktreeId'
  | 'activeWorkspaceExecutionHostId'
  | 'projects'
  | 'repos'
  | 'settings'
  | 'worktreesByRepo'
> &
  Partial<Pick<AppState, 'folderWorkspaces' | 'projectGroups'>>

// Reuse fallback identities so WeakMap slice indexes hit instead of rebuilding on every read.
const EMPTY_WORKTREES_BY_REPO: AppState['worktreesByRepo'] = {}

/** The workspace record a worktree id resolves to: the worktree itself, or the folder's runtime repo row. */
export function getLocalProjectRuntimeWorkspace(
  state: LocalProjectRuntimeState,
  worktreeId?: string | null
): Pick<Worktree, 'id' | 'repoId' | 'projectId' | 'path' | 'hostId'> | null {
  const targetWorktreeId = worktreeId ?? state.activeWorktreeId
  if (!targetWorktreeId) {
    return null
  }
  const scope = parseWorkspaceKey(targetWorktreeId)
  if (scope?.type !== 'folder') {
    return (
      getIndexedWorktreeById(
        selectWorktreesByRepo(state) ?? EMPTY_WORKTREES_BY_REPO,
        targetWorktreeId
      ) ?? null
    )
  }
  const selected = getProjectRuntimeFolder(
    state,
    targetWorktreeId,
    targetWorktreeId === state.activeWorktreeId
      ? (state.activeWorkspaceExecutionHostId ?? undefined)
      : undefined
  )
  const folder = selected
    ? {
        ...selected.workspace,
        executionHostId: selected.hostId,
        connectionId: selected.connectionId
      }
    : undefined
  const repo = findLocalFolderWorkspaceRuntimeRepo(
    {
      folderWorkspaces: selectFolderWorkspaces(state) ?? [],
      projectGroups: state.projectGroups ?? [],
      repos: state.repos
    },
    scope.folderWorkspaceId,
    folder
  )
  return folder && repo
    ? {
        id: targetWorktreeId,
        repoId: repo.id,
        path: folder.folderPath,
        hostId: getRepoExecutionHostId(folder)
      }
    : null
}
