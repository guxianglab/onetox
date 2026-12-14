import type React from 'react'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { PrimaryAction } from '../review/source-control-primary-action-types'
import { Button } from '@/components/ui/button'
import { PrimaryActionTooltip } from '../review/source-control-primary-action-tooltip'
import { HostedReviewHeaderLink } from '../review/hosted-review-header-chrome'

export function HostedReviewToolbarLink({
  review,
  onOpenHostedReviewInChecks
}: {
  review: HostedReviewInfo
  onOpenHostedReviewInChecks: () => void
}): React.JSX.Element {
  // Shares the branch row: the link keeps its size and the branch name truncates instead.
  return (
    <HostedReviewHeaderLink
      review={review}
      onOpenHostedReviewInChecks={onOpenHostedReviewInChecks}
    />
  )
}

// The action model disables this while generating or creating; the composer footer owns progress.
export function CreatePrHeaderButton({
  action,
  onClick
}: {
  action: PrimaryAction
  onClick: () => void
}): React.JSX.Element {
  return (
    <PrimaryActionTooltip action={action} side="bottom">
      <span className="inline-flex shrink-0">
        <Button
          type="button"
          size="xs"
          disabled={action.disabled}
          onClick={onClick}
          className="h-6 shrink-0 px-2 text-[11px]"
        >
          {action.label}
        </Button>
      </span>
    </PrimaryActionTooltip>
  )
}
