import { useRef, useState } from 'react'
import { localizedHostedReviewCopy } from '@/i18n/hosted-review-localized-copy'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { resolveHostedReviewCreationProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-creation-providers'
import { isStaleMergedGitHubReviewForHead } from '@/store/slices/hosted-review/hosted-review-cache-state'
import type { SourceControlWorktreeContext } from '../listing/use-worktree-context'
import type {
  HostedReviewCreationProviderHint,
  HostedReviewCreationRequestState,
  HostedReviewCreationState
} from './hosted-review-creation-state'
import { useTranslate } from '@/i18n/use-translate'

/** Scope both cached reviews and eligibility so previous-target responses are ignored. */
export function useSourceControlHostedReviewState({
  activeRepoId,
  activeWorktreeId,
  branchName,
  currentHeadOid,
  hostedReviewCacheKey,
  hostedReviewEntryData
}: {
  activeRepoId: string | null
  activeWorktreeId: string | null
  branchName: string
  currentHeadOid?: string | null
  hostedReviewCacheKey: string | null
  hostedReviewEntryData: SourceControlWorktreeContext['hostedReviewEntryData']
  linkedPR: number | null
  suppressedGitHubPR: number | null
}) {
  const t = useTranslate()
  const [hostedReviewCreationState, setHostedReviewCreationState] =
    useState<HostedReviewCreationState | null>(null)
  const [hostedReviewCreationRequestState, setHostedReviewCreationRequestState] =
    useState<HostedReviewCreationRequestState | null>(null)
  const hostedReviewCreationProviderHintRef = useRef<HostedReviewCreationProviderHint>({
    repoId: null,
    worktreeId: null,
    branch: '',
    provider: 'gitlab'
  })

  const scopedHostedReviewCreation =
    hostedReviewCreationState &&
    activeRepoId === hostedReviewCreationState.repoId &&
    activeWorktreeId === hostedReviewCreationState.worktreeId &&
    branchName === hostedReviewCreationState.branch
      ? hostedReviewCreationState.data
      : null
  const currentHostedReview = isStaleMergedGitHubReviewForHead(
    { data: hostedReviewEntryData },
    currentHeadOid
  )
    ? null
    : hostedReviewEntryData
  const rawHostedReview: HostedReviewInfo | null = hostedReviewCacheKey ? currentHostedReview : null
  const hasSuppressedGitHubPR = false
  const hostedReview = rawHostedReview
  const hostedReviewCreation = scopedHostedReviewCreation
  const hostedReviewCreateProvider = resolveHostedReviewCreationProvider(
    hostedReviewCreation?.provider
  )
  const hostedReviewCreateCopy = localizedHostedReviewCopy(hostedReviewCreateProvider, t)

  return {
    hasSuppressedGitHubPR,
    hostedReview,
    hostedReviewCreateCopy,
    hostedReviewCreateProvider,
    hostedReviewCreation,
    hostedReviewCreationProviderHintRef,
    hostedReviewCreationRequestState,
    setHostedReviewCreationRequestState,
    setHostedReviewCreationState
  }
}

export type SourceControlHostedReviewState = ReturnType<typeof useSourceControlHostedReviewState>
