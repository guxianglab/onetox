import type { AppState } from '@/store/types'

export type WorktreePaletteCacheInputs = {
  hostedReviewCache: AppState['hostedReviewCache'] | null
}

export const EMPTY_WORKTREE_PALETTE_CACHE_INPUTS: WorktreePaletteCacheInputs = Object.freeze({
  hostedReviewCache: null
})

export function selectWorktreePaletteCacheInputs(
  state: Pick<AppState, 'hostedReviewCache'>,
  active: boolean
): WorktreePaletteCacheInputs {
  // Closed palettes stay mounted; ignore Checks cache churn while their results are invisible.
  if (!active) {
    return EMPTY_WORKTREE_PALETTE_CACHE_INPUTS
  }
  return {
    hostedReviewCache: state.hostedReviewCache
  }
}
