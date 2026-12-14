import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { Worktree } from '../../../../../../shared/worktree/types'

type LinkedReviewMetadataProvider = Exclude<HostedReviewInfo['provider'], 'unsupported'>

export function isCachedMergedBranchPRCurrentForWorktree(
  cachedPR: HostedReviewInfo | null | undefined,
  worktree: Pick<Worktree, 'head'>
): boolean {
  return (
    cachedPR?.state === 'merged' &&
    typeof cachedPR.headSha === 'string' &&
    cachedPR.headSha.length > 0 &&
    typeof worktree.head === 'string' &&
    worktree.head.length > 0 &&
    // A merged PR still belongs to a worktree behind web/update-branch commits; match main’s containment rule.
    (cachedPR.headSha === worktree.head || cachedPR.confirmedContainedHeadOid === worktree.head)
  )
}

type LinkedReviewNumbers = {
  linkedGitLabMR: number | null
  linkedGiteaPR: number | null
}

export type WorktreeCardPrDisplay =
  | HostedReviewInfo
  | {
      provider: LinkedReviewMetadataProvider
      number: number
      title: string
      state?: HostedReviewInfo['state']
      url?: string
      status?: HostedReviewInfo['status']
      checksSummary?: HostedReviewInfo['checksSummary']
    }

type WorktreeCardPrDisplayOptions = {
  reviewHintKey?: string
  branchLookupGitHubPRNumber?: number | null
  suppressedGitHubPR?: number | null
}

function getLinkedReviewNumber(
  provider: LinkedReviewMetadataProvider,
  links: LinkedReviewNumbers
): number | null {
  switch (provider) {
    case 'gitlab':
      return links.linkedGitLabMR
    case 'gitea':
      return links.linkedGiteaPR
  }
}

function makeLinkedReviewFallback(
  provider: LinkedReviewMetadataProvider,
  number: number,
  review: HostedReviewInfo | null | undefined,
  t: Translate = translate
): WorktreeCardPrDisplay {
  const isMergeRequest = provider === 'gitlab'
  const unavailable = isMergeRequest
    ? t(
        'auto.components.sidebar.worktreeCardPrDisplay.mrDetailsUnavailable',
        'MR details unavailable'
      )
    : t(
        'auto.components.sidebar.worktreeCardPrDisplay.prDetailsUnavailable',
        'PR details unavailable'
      )
  const loading = isMergeRequest
    ? t('auto.components.sidebar.worktreeCardPrDisplay.loadingMr', 'Loading MR...')
    : t('auto.components.sidebar.worktreeCardPrDisplay.loadingPr', 'Loading PR...')
  return {
    provider,
    number,
    // Persisted review links must remain visible while provider details warm up.
    title: review === null ? unavailable : loading
  }
}

export function getWorktreeCardPrDisplay(
  review: HostedReviewInfo | null | undefined,
  _linkedPR: number | null,
  linkedGitLabMR: number | null = null,
  _linkedBitbucketPR: number | null = null,
  _linkedAzureDevOpsPR: number | null = null,
  linkedGiteaPR: number | null = null,
  options: WorktreeCardPrDisplayOptions = {},
  t?: Translate
): WorktreeCardPrDisplay | null {
  const links = {
    linkedGitLabMR,
    linkedGiteaPR
  }
  if (review) {
    if (review.provider === 'unsupported') {
      return review
    }
    const linkedReviewNumber = getLinkedReviewNumber(review.provider, links)
    if (linkedReviewNumber === null) {
      if (review.provider !== 'gitlab') {
        return review
      }
      // Linked lookups can outlive their requesting metadata; only neutral branch results are safe when unlinked.
      return options.reviewHintKey === '' ? review : null
    }
    if (review.number === linkedReviewNumber) {
      return review
    }
    return makeLinkedReviewFallback(review.provider, linkedReviewNumber, undefined, t)
  }

  if (linkedGitLabMR !== null) {
    return makeLinkedReviewFallback('gitlab', linkedGitLabMR, review, t)
  }

  if (linkedGiteaPR !== null) {
    return makeLinkedReviewFallback('gitea', linkedGiteaPR, review, t)
  }

  return null
}
