import type { AppState } from '@/store/types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { Translate } from '@/i18n/use-translate'
import type { WorktreeCardPrDisplay } from './worktree-card-pr-display'
import {
  deriveWorktreeCardPrDisplay,
  getWorktreeReviewCacheKeys
} from './worktree-card-pr-derivation'

export const getWorktreeCardReviewCacheKeys = getWorktreeReviewCacheKeys

export function resolveWorktreeCardReview(
  worktree: Worktree,
  hostedReviewEntry: AppState['hostedReviewCache'][string] | undefined,
  t?: Translate
) {
  return {
    linkedGitLabMR: worktree.linkedGitLabMR ?? null,
    linkedGiteaPR: worktree.linkedGiteaPR ?? null,
    ...deriveWorktreeCardPrDisplay(worktree, hostedReviewEntry, t)
  }
}

/** The PR state a workspace card shows, or null when it shows none. */
export function selectWorktreeCardReviewState(
  state: Pick<AppState, 'hostedReviewCache' | 'settings'>,
  worktree: Worktree,
  repo: Repo | undefined
): WorktreeCardPrDisplay['state'] | null {
  const { hostedReviewCacheKey } = getWorktreeCardReviewCacheKeys(
    worktree,
    repo,
    state.settings
  )
  return (
    resolveWorktreeCardReview(
      worktree,
      hostedReviewCacheKey ? state.hostedReviewCache[hostedReviewCacheKey] : undefined
    ).prDisplay?.state ?? null
  )
}
