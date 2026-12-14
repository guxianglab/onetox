import {
  selectWorktreesByRepo,
  selectFolderWorkspaces
} from '@/store/workspaces/catalog/workspace-record-fields'
import type { AppState } from '@/store/types'
import { getIndexedAllWorktrees } from '@/store/slices/worktrees/listing/worktree-catalog-index'
import {
  getRepoExecutionHostId,
  parseExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import type { DesktopSidebarFacts } from '../../../../../../shared/sidebar-list/feed-facts/desktop-sidebar-facts'
import { folderWorkspaceKey } from '../../../../../../shared/workspace/identity/workspace-scope'

type WindowFactsState = Pick<
  AppState,
  | 'activeWorktreeId'
  | 'activeWorkspaceExecutionHostId'
  | 'worktreesByRepo'
  | 'folderWorkspaces'
  | 'repos'
  | 'workspaceHostOrder'
>

/** The same facts from the window's own store, in main's shape, for the rows the local runtime owns. */
export function readWindowDesktopSidebarFacts(state: WindowFactsState): DesktopSidebarFacts {
  const pinned = [
    ...getIndexedAllWorktrees(selectWorktreesByRepo(state))
      .filter((worktree) => worktree.isPinned)
      .map((worktree) => worktree.id),
    ...selectFolderWorkspaces(state)
      .filter((folder) => folder.isPinned)
      .map((folder) => folderWorkspaceKey(folder.id))
  ]
  return {
    desktopActive: {
      hostId: state.activeWorkspaceExecutionHostId ?? null,
      worktreeId: state.activeWorktreeId ?? null
    },
    pinnedWorkspaceIds: [...new Set(pinned)].sort(),
    repoOrder: state.repos
      .map((repo) => ({ hostId: getRepoExecutionHostId(repo), repoId: repo.id }))
      .filter((entry) => parseExecutionHostId(entry.hostId)?.kind !== 'runtime'),
    workspaceHostOrder: [...state.workspaceHostOrder],
    // SSH and WSL hosts no longer exist in this build; the facts records stay empty for parity.
    sshHosts: {},
    wslHosts: {}
  }
}
