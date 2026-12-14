import type { WorktreeMetaBatchUpdate } from './worktree-meta-update-options'
import type { WorktreeSliceGet } from '../listing/worktree-slice-types'
import {
  selectWorktreesByRepo,
  selectDetectedWorktreesByRepo
} from '../../../workspaces/catalog/workspace-record-fields'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { applyWorktreeUpdates } from './worktree-meta-update-application'
import { applyDetectedWorktreeUpdates } from '../listing/detected-worktree-meta'
import { getHostedReviewCacheKey } from '../../hosted-review/hosted-review-cache-identity'

type WorktreeMetaStateUpdate = WorktreeMetaBatchUpdate & {
  reviewRepo?: Repo
  reviewBranch?: string
}

export function buildWorktreeMetaStateUpdate(
  s: ReturnType<WorktreeSliceGet>,
  { worktreeId, updates, executionHostId, reviewRepo, reviewBranch }: WorktreeMetaStateUpdate
) {
  const worktreesByRepo = selectWorktreesByRepo(s)
  const detectedWorktreesByRepo = selectDetectedWorktreesByRepo(s)
  const nextWorktrees = applyWorktreeUpdates(worktreesByRepo, worktreeId, updates, executionHostId)
  const nextDetectedWorktrees = applyDetectedWorktreeUpdates(
    detectedWorktreesByRepo,
    worktreeId,
    updates,
    executionHostId
  )
  const cacheKey =
    reviewRepo && reviewBranch
      ? getHostedReviewCacheKey(
          reviewRepo.path,
          reviewBranch,
          s.settings,
          reviewRepo.id,
          reviewRepo.connectionId,
          reviewRepo.executionHostId,
          true
        )
      : null
  const hostedReviewCache = s.hostedReviewCache ?? {}
  if (
    nextWorktrees === worktreesByRepo &&
    nextDetectedWorktrees === detectedWorktreesByRepo &&
    !cacheKey
  ) {
    return s
  }

  const nextHostedReviewCache =
    cacheKey && hostedReviewCache[cacheKey]
      ? (() => {
          const next = { ...hostedReviewCache }
          delete next[cacheKey]
          return next
        })()
      : hostedReviewCache

  return {
    ...(nextWorktrees !== worktreesByRepo
      ? { worktreesByRepo: nextWorktrees, sortEpoch: s.sortEpoch + 1 }
      : {}),
    ...(nextDetectedWorktrees !== detectedWorktreesByRepo
      ? { detectedWorktreesByRepo: nextDetectedWorktrees }
      : {}),
    ...(nextHostedReviewCache !== hostedReviewCache
      ? { hostedReviewCache: nextHostedReviewCache }
      : {})
  }
}
