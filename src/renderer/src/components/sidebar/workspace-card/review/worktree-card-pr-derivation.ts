import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { AppState } from '@/store/types'
import { getHostedReviewCacheKey } from '@/store/slices/hosted-review/hosted-review-cache-identity'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { getWorktreeGitIdentityDisplay } from '../../../../../../shared/worktree/row-display/git-identity-display'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import { getDetachedWorkspaceReviewRequest } from './workspace-detached-review-request'
import { getWorktreeCardPrDisplay, type WorktreeCardPrDisplay } from './worktree-card-pr-display'

type HostedReviewEntry = AppState['hostedReviewCache'][string]

/** The cache entries a worktree's review is read from; subscribe to only these. */
export function getWorktreeReviewCacheKeys(
  worktree: Worktree,
  repo: Repo | undefined,
  settings: GlobalSettings | null | undefined
): { branch: string; hostedReviewCacheKey: string } {
  const gitIdentityDisplay = getWorktreeGitIdentityDisplay(worktree)
  const branch = gitIdentityDisplay?.kind === 'branch' ? gitIdentityDisplay.branchName : ''
  const hostedReviewCacheKey =
    getDetachedWorkspaceReviewRequest(worktree, repo)?.key ??
    (repo && branch
      ? getHostedReviewCacheKey(
          repo.path,
          branch,
          settings,
          repo.id,
          repo.connectionId,
          repo.executionHostId,
          true
        )
      : '')
  return { branch, hostedReviewCacheKey }
}

/** The review a card shows, from its cache entry and linked review numbers. */
export function deriveWorktreeCardPrDisplay(
  worktree: Worktree,
  hostedReviewEntry: HostedReviewEntry | undefined,
  t: Translate = translate
): { prDisplay: WorktreeCardPrDisplay | null } {
  const hostedReview: HostedReviewInfo | null | undefined =
    hostedReviewEntry !== undefined ? hostedReviewEntry.data : undefined
  const linkedGitLabMR = worktree.linkedGitLabMR ?? null
  const linkedGiteaPR = worktree.linkedGiteaPR ?? null
  const prDisplay = getWorktreeCardPrDisplay(
    hostedReview,
    null,
    linkedGitLabMR,
    null,
    null,
    linkedGiteaPR,
    { reviewHintKey: hostedReviewEntry?.linkedReviewHintKey },
    t
  )
  return { prDisplay }
}
