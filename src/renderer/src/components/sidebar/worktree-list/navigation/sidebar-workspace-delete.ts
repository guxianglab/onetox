import { useAppStore } from '@/store'
import { parseWorkspaceKey } from '../../../../../../shared/workspace/identity/workspace-scope'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { isContextWorktreeDeletable } from '../../workspace-actions/context-menu/worktree-context-menu-policy'
import {
  createWorktreeContextMenuDeleteIntent,
  type WorktreeContextMenuDeleteIntent
} from '../../workspace-actions/context-menu/worktree-context-menu-delete-intent'
import { getDeleteStateForWorktreeHost } from '../../workspace-actions/deletion/worktree-delete-state-host-match'

export function resolveSidebarWorkspaceDeleteIntent(args: {
  selectedWorktrees: readonly Worktree[]
  repoMap: ReadonlyMap<string, Repo>
}): WorktreeContextMenuDeleteIntent | null {
  const { selectedWorktrees, repoMap } = args
  const state = useAppStore.getState()
  if (
    selectedWorktrees.length === 0 ||
    selectedWorktrees.some(
      (item) => getDeleteStateForWorktreeHost(item, state.deleteStateByWorktreeId)?.isDeleting
    )
  ) {
    return null
  }
  const deletable = selectedWorktrees.filter((item) =>
    isContextWorktreeDeletable(item, repoMap.get(item.repoId))
  )
  const isMultiContext = selectedWorktrees.length > 1
  if (isMultiContext && deletable.length === 0) {
    return null
  }
  const single = selectedWorktrees[0]
  if (!single) {
    return null
  }
  const scope = parseWorkspaceKey(single.id)
  const folderWorkspaceId = scope?.type === 'folder' ? scope.folderWorkspaceId : undefined
  if (
    !isMultiContext &&
    !folderWorkspaceId &&
    !isContextWorktreeDeletable(single, repoMap.get(single.repoId))
  ) {
    return null
  }
  return createWorktreeContextMenuDeleteIntent({
    worktree: single,
    batchDeleteWorktrees: deletable,
    isMultiContext,
    folderWorkspaceId
  })
}
