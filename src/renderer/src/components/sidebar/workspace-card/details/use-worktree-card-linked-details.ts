import { useTranslate } from '@/i18n/use-translate'
import { getReadonlyWorkspaceAttachments } from '../../../../../../shared/workspace-attachments/workspace-attachments'
import type {
  WorktreeCardIssueDisplay,
  WorktreeCardLinearIssueDisplay
} from '../metadata/worktree-card-meta-types'
import {
  coerceWorktreeCardVisibleTitle,
  getWorktreeCardTitleDisplay
} from '../identity/worktree-card-title-display'
import { useWorkspaceDeleteModifierPressed } from '../../workspace-actions/deletion/workspace-delete-quick-action'
import type { WorktreeCardProps } from '../controller/worktree-card-model'
import type { useWorktreeCardFoundation } from '../controller/use-worktree-card-foundation'
import type { useWorktreeCardReviewDetails } from './use-worktree-card-review-details'

type Foundation = ReturnType<typeof useWorktreeCardFoundation>
type ReviewDetails = ReturnType<typeof useWorktreeCardReviewDetails>

export function useWorktreeCardLinkedDetails({
  worktree,
  newCardStyle,
  deleteState,
  branch,
  prDisplay
}: Pick<WorktreeCardProps, 'worktree'> &
  Pick<Foundation, 'newCardStyle' | 'deleteState'> &
  Pick<ReviewDetails, 'branch' | 'prDisplay'>) {
  const t = useTranslate()
  // GitHub issue details were fetched per link; with issues gone, linked rows keep their number only.
  const issueDisplay: WorktreeCardIssueDisplay | null = worktree.linkedIssue
    ? {
        number: worktree.linkedIssue,
        title: t(
          'auto.components.sidebar.useWorktreeCardLinkedDetails.issueUnavailable',
          'Issue details unavailable'
        )
      }
    : null

  // Linear rows keep their stored link; an attachment URL stands in for the fetched issue details.
  let linearIssueUrlFallback: string | undefined
  if (worktree.linkedLinearIssue) {
    const attachments = getReadonlyWorkspaceAttachments(worktree)
    let matchCount = 0
    for (let i = 0; i < attachments.length; i += 1) {
      const item = attachments[i]
      if (
        item.provider === 'linear' &&
        (item.identifier ?? item.linearIdentifier) === worktree.linkedLinearIssue
      ) {
        matchCount += 1
        if (matchCount === 1) {
          linearIssueUrlFallback = item.url
        } else {
          linearIssueUrlFallback = undefined
          break
        }
      }
    }
  }
  const linearIssue: WorktreeCardLinearIssueDisplay | null = worktree.linkedLinearIssue
    ? {
        identifier: worktree.linkedLinearIssue,
        title: worktree.linkedLinearIssue,
        url: linearIssueUrlFallback
      }
    : null
  const linearIssueDisplay = linearIssue

  const visibleCardTitle = newCardStyle
    ? getWorktreeCardTitleDisplay({
        storedDisplayName: worktree.displayName,
        displayNameMode: worktree.displayNameMode,
        branchName: branch,
        reviewTitle: prDisplay?.title
      })
    : coerceWorktreeCardVisibleTitle(worktree.displayName)
  const isDeleting = deleteState?.isDeleting ?? false
  const isQueuedForDeletion = deleteState?.phase === 'queued'
  const deleteLabel = isDeleting
    ? isQueuedForDeletion
      ? t('auto.components.sidebar.WorktreeCard.ef18787206', 'Queued for deletion')
      : t('auto.components.sidebar.WorktreeCard.691ccfd622', 'Deleting…')
    : ''
  const deleteModifierPressed = useWorkspaceDeleteModifierPressed()

  return {
    issueDisplay,
    linearIssue,
    linearIssueDisplay,
    visibleCardTitle,
    isDeleting,
    isQueuedForDeletion,
    deleteLabel,
    deleteModifierPressed
  }
}
