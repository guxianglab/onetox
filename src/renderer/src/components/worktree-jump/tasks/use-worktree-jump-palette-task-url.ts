import { useMemo } from 'react'
import {
  getCmdJTaskUrlCreatePreview,
  type CmdJTaskSourceUrl
} from '@/lib/workspace/search/worktrees/worktree-palette-task-url-match'
import type { WorktreePaletteRequestGuard } from '@/lib/workspace/search/worktrees/worktree-palette-create-action'

export function useWorktreeJumpPaletteTaskUrl({
  taskSourceUrl,
  createLookupGuard
}: {
  visible: boolean
  createWorktreeName: string
  taskSourceUrl: CmdJTaskSourceUrl | null
  createLookupGuard: WorktreePaletteRequestGuard
}) {
  const taskUrlCreatePreview = useMemo(
    () => (taskSourceUrl ? getCmdJTaskUrlCreatePreview(taskSourceUrl) : null),
    [taskSourceUrl]
  )

  return {
    taskUrlCreatePreview,
    createLookupGuard
  }
}

export type WorktreeJumpPaletteTaskUrl = ReturnType<typeof useWorktreeJumpPaletteTaskUrl>
