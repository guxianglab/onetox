import { pickerRepos } from '../../../../../shared/project/catalog/hidden-projects'
import type { WorktreeJumpPaletteCreateWorktreeInput } from './worktree-jump-palette-create-worktree-input'
import { useAppStore } from '@/store/index'
import { isGitRepoKind } from '../../../../../shared/repository/repo-kind'
import { isWorktreePaletteCreateActivationAllowed } from '@/lib/workspace/search/worktrees/worktree-palette-create-action'

export function createWorktreeJumpPaletteWorktreeHandler({
  closeModal,
  createWorktreeName,
  liveQueryRef,
  openModal,
  prefetchCreateWorkspaceBaseForComposer,
  recordFeatureInteraction,
  selectionMovedByUserRef,
  skipRestoreFocusRef,
  taskSourceUrl,
  taskUrlCreatePreview
}: WorktreeJumpPaletteCreateWorktreeInput): () => void {
  return () => {
    const trimmed = createWorktreeName.trim()
    if (liveQueryRef.current.trim() !== trimmed) {
      return
    }
    if (
      !isWorktreePaletteCreateActivationAllowed({
        hasTaskUrlIntent: taskSourceUrl !== null,
        hasCreateName: trimmed.length > 0,
        selectionMovedByUser: selectionMovedByUserRef.current
      })
    ) {
      return
    }
    const openComposer = (data: Record<string, unknown>): void => {
      skipRestoreFocusRef.current = true
      prefetchCreateWorkspaceBaseForComposer(
        typeof data.initialRepoId === 'string' ? data.initialRepoId : undefined
      )
      closeModal()
      recordFeatureInteraction('cmd-j-create-workspace')
      queueMicrotask(() =>
        openModal('new-workspace-composer', { ...data, telemetrySource: 'command_palette' })
      )
    }

    if (taskUrlCreatePreview) {
      const state = useAppStore.getState()
      const eligibleRepos = pickerRepos(state.repos).filter((repo) => isGitRepoKind(repo))
      const repo =
        (state.activeRepoId &&
          eligibleRepos.find((candidate) => candidate.id === state.activeRepoId)) ||
        eligibleRepos[0]
      openComposer(
        repo ? { prefilledName: trimmed, initialRepoId: repo.id } : { prefilledName: trimmed }
      )
      return
    }
    openComposer(trimmed ? { prefilledName: trimmed } : {})
  }
}
