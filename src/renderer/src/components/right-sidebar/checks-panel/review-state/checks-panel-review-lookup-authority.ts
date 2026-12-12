import type { HostedReviewLookupAuthority as ChecksPanelReviewLookup } from '../../../../../../shared/source-control/hosted-review/hosted-review-create-confirmation'
import type { HostedReviewLookupOutcome } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { isPositiveHostedReviewNumber } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'

type ReviewLookupNumberLike = number | null | undefined

export type ChecksPanelReviewLookupInput = {
  /** Positive hosted-review cache for the exact context, when present. */
  hostedReview:
    | { provider?: string | null; number?: ReviewLookupNumberLike; url?: string | null }
    | null
    | undefined
  /** Durable linked review number for the exact context. */
  linkedReviewNumber?: ReviewLookupNumberLike
  /** Settled eligibility lookup outcome for the exact context. */
  eligibilityReviewLookupOutcome?: HostedReviewLookupOutcome | null
  /** Eligibility review summary (may be summary-only). */
  eligibilityReview?: { number?: ReviewLookupNumberLike; url?: string | null } | null
}

export type ChecksPanelReviewLookupResult = {
  state: ChecksPanelReviewLookup
  /** Trusted http(s) URL for Open Review, when one is known; else null. */
  openReviewUrl: string | null
}

/** Allow only credential-free HTTP(S) URLs to keep credentials out of browser history and shell logs. */
export function normalizeTrustedReviewUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null
  }
  const trimmed = url.trim()
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }
  // Parse schemes/userinfo; a prefix regex alone would forward embedded credentials.
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return null
  }
  return trimmed
}

export function resolveChecksPanelReviewLookup(
  input: ChecksPanelReviewLookupInput
): ChecksPanelReviewLookupResult {
  // Positive evidence overrides cached absence until a newer accepted result resolves the conflict.
  const openReviewUrl =
    normalizeTrustedReviewUrl(input.hostedReview?.url) ??
    normalizeTrustedReviewUrl(input.eligibilityReview?.url)
  const hasPositiveEvidence =
    isPositiveHostedReviewNumber(input.linkedReviewNumber) ||
    isPositiveHostedReviewNumber(input.hostedReview?.number) ||
    isPositiveHostedReviewNumber(input.eligibilityReview?.number) ||
    input.eligibilityReviewLookupOutcome === 'found' ||
    (input.hostedReview != null && openReviewUrl !== null)
  if (hasPositiveEvidence) {
    return { state: 'positive_unresolved', openReviewUrl }
  }

  if (input.eligibilityReviewLookupOutcome === 'not_found') {
    return { state: 'not_found', openReviewUrl: null }
  }

  return { state: 'unknown', openReviewUrl: null }
}
