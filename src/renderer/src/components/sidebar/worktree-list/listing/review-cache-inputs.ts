import type { AppState } from '@/store/types'
import type { WorktreeCardProperty } from '../../../../../../shared/ui-chrome/ui-chrome-types'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  selectDrawsNewWorktreeCards,
  selectDrawsWorktreeCardV2
} from '@/store/appearance/worktree-card-style'

export type WorktreeListReviewCacheState = Pick<
  AppState,
  'folderWorkspaces' | 'hostedReviewCache' | 'settings' | 'worktreeCardsIntroChoice'
>

export type WorktreeListReviewCacheInputs = {
  hostedReviewCache: AppState['hostedReviewCache'] | null
}

export const EMPTY_WORKTREE_LIST_REVIEW_CACHE_INPUTS: WorktreeListReviewCacheInputs = Object.freeze(
  {
    hostedReviewCache: null
  }
)

export function selectWorktreeListReviewCacheInputs(
  state: WorktreeListReviewCacheState,
  cardProperties: readonly WorktreeCardProperty[]
): WorktreeListReviewCacheInputs {
  const hasFolderWorkspaces = selectFolderWorkspaces(state).length > 0
  const newCardStyle = selectDrawsNewWorktreeCards(state)
  const newCardStyleV2 = selectDrawsWorktreeCardV2(state)
  const folderCardsNeedReview =
    hasFolderWorkspaces &&
    (newCardStyle && !newCardStyleV2
      ? cardProperties.includes('status')
      : cardProperties.includes('pr'))
  const needsHostedReviewCache = newCardStyle && folderCardsNeedReview

  // Cards subscribe per entry; only synthetic folder cards need the whole cache.
  if (!needsHostedReviewCache) {
    return EMPTY_WORKTREE_LIST_REVIEW_CACHE_INPUTS
  }
  return {
    hostedReviewCache: state.hostedReviewCache
  }
}
