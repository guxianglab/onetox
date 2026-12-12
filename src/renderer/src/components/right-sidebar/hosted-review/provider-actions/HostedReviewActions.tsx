import React, { useCallback, useMemo } from 'react'
import { LoaderCircle, GitMerge, ChevronDown, GitPullRequestClosed } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { GitHubPRMergeMethod } from '../../../../../../shared/source-control/hosted-review/pull-request-types'
import {
  resolveGitHubPRMergeMethods,
  GITHUB_PR_MERGE_METHOD_I18N_KEYS
} from '../../../../../../shared/source-control/hosted-review/merge/pull-request-merge-methods'
import { runWorktreeDelete } from '../../../sidebar/workspace-actions/deletion/delete-worktree-flow'
import { getDeleteStateForWorktreeHost } from '../../../sidebar/workspace-actions/deletion/worktree-delete-state-host-match'
import { presentGitLabMRMergeState } from './gitlab-mr-merge-state'
import {
  ClosedReviewActions,
  DraftReviewActions,
  HostedReviewActionError,
  MergedReviewActions
} from './HostedReviewStateActions'
import { useHostedReviewActions, type HostedReviewActionInfo } from './use-hosted-review-actions'
import {
  RIGHT_SIDEBAR_MERGE_PRIMARY_BUTTON_CLASS,
  RIGHT_SIDEBAR_PRIMARY_BUTTON_LABEL_CLASS,
  RIGHT_SIDEBAR_SPLIT_ACTION_ROW_CLASS
} from '../../right-sidebar-primary-action-layout'
import { useTranslate } from '@/i18n/use-translate'
import { localizedHostedReviewCopy } from '@/i18n/hosted-review-localized-copy'

const MERGE_METHOD_FALLBACK_LABELS: Record<GitHubPRMergeMethod, string> = {
  squash: 'Squash and merge',
  merge: 'Merge',
  rebase: 'Rebase and merge'
}

export default function HostedReviewActions({
  review,
  repo,
  worktree,
  onRefreshReview
}: {
  review: HostedReviewActionInfo
  repo: Repo
  worktree: Worktree
  onRefreshReview: () => Promise<void>
}): React.JSX.Element | null {
  const t = useTranslate()
  const isDeletingWorktree = useAppStore(
    (s) => getDeleteStateForWorktreeHost(worktree, s.deleteStateByWorktreeId)?.isDeleting ?? false
  )
  const isGitLab = review.provider === 'gitlab'
  const { shortLabel, reviewLabel } = localizedHostedReviewCopy('gitlab', t)
  const mergeMethods = useMemo(() => resolveGitHubPRMergeMethods(null), [])
  const mergeMethodLabel = useCallback(
    (method: GitHubPRMergeMethod) =>
      t(GITHUB_PR_MERGE_METHOD_I18N_KEYS[method], MERGE_METHOD_FALLBACK_LABELS[method]),
    [t]
  )
  const {
    merging,
    readying,
    stateUpdating,
    actionError,
    handleMerge,
    handleMarkReadyForReview,
    handleCloseReview,
    handleReopenReview
  } = useHostedReviewActions({
    review,
    repo,
    isGitLab,
    shortLabel,
    reviewLabel,
    defaultMergeMethod: mergeMethods.defaultMethod,
    onRefreshReview
  })
  const isUpdatingReviewState = stateUpdating !== null
  const mergePresentation = useMemo(
    () =>
      isGitLab
        ? presentGitLabMRMergeState(review, t)
        : {
            label: mergeMethodLabel(mergeMethods.defaultMethod),
            tooltip: '',
            directMergeAvailable: false
          },
    // Review state and copy drive the presentation; translate() reads the UI language implicitly.
    [isGitLab, review, t, mergeMethodLabel, mergeMethods.defaultMethod]
  )
  const primaryMergeDisabled =
    merging || isUpdatingReviewState || !mergePresentation.directMergeAvailable
  const menuDisabled = merging || isUpdatingReviewState

  const handleDeleteWorktree = useCallback(() => {
    // Share the delete funnel so skip-confirm, main-worktree, and child-workspace safeguards cannot drift.
    runWorktreeDelete(worktree.id, worktree.hostId ? { expectedHostId: worktree.hostId } : {})
  }, [worktree.hostId, worktree.id])

  if (review.state === 'draft' && isGitLab) {
    return (
      <DraftReviewActions
        shortLabel={shortLabel}
        reviewLabel={reviewLabel}
        isGitLab={isGitLab}
        readying={readying}
        stateUpdating={stateUpdating}
        actionError={actionError}
        onMarkReadyForReview={() => void handleMarkReadyForReview()}
        onCloseReview={() => void handleCloseReview()}
      />
    )
  }

  if (review.state === 'open' && isGitLab) {
    return (
      <div className="space-y-1.5">
        <TooltipProvider>
          <div className={RIGHT_SIDEBAR_SPLIT_ACTION_ROW_CLASS}>
            <Tooltip>
              <TooltipTrigger asChild>
                {/* The span receives tooltip pointer events when the merge button is disabled. */}
                <span
                  className={cn(
                    'inline-flex min-w-0 max-w-full shrink',
                    primaryMergeDisabled && 'cursor-not-allowed'
                  )}
                >
                  <Button
                    type="button"
                    size="xs"
                    className={cn(
                      'rounded-r-none px-3 text-[11px]',
                      RIGHT_SIDEBAR_MERGE_PRIMARY_BUTTON_CLASS,
                      'bg-green-600 text-white hover:bg-green-700',
                      'disabled:opacity-50 disabled:cursor-not-allowed'
                    )}
                    onClick={() => void handleMerge(mergeMethods.defaultMethod)}
                    disabled={primaryMergeDisabled}
                  >
                    {merging ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <GitMerge className="size-3.5" />
                    )}
                    <span className={RIGHT_SIDEBAR_PRIMARY_BUTTON_LABEL_CLASS}>
                      {merging
                        ? t(
                            'auto.components.right.sidebar.HostedReviewActions.d2ca293f3d',
                            'Working...'
                          )
                        : mergePresentation.directMergeAvailable
                          ? (mergePresentation.label ??
                            mergeMethodLabel(mergeMethods.defaultMethod))
                          : mergePresentation.label}
                    </span>
                  </Button>
                </span>
              </TooltipTrigger>
              {primaryMergeDisabled && mergePresentation.tooltip ? (
                <TooltipContent side="bottom" sideOffset={4}>
                  {mergePresentation.tooltip}
                </TooltipContent>
              ) : null}
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="xs"
                  className={cn(
                    'rounded-l-none border-l border-green-700/50 px-1.5 shrink-0',
                    'bg-green-600 text-white hover:bg-green-700',
                    'disabled:opacity-50 disabled:cursor-not-allowed'
                  )}
                  disabled={menuDisabled}
                  aria-label={t(
                    'auto.components.right.sidebar.HostedReviewActions.2bfaf4379c',
                    'More {{value0}} actions',
                    { value0: reviewLabel }
                  )}
                  title={t(
                    'auto.components.right.sidebar.HostedReviewActions.9845a71e17',
                    'More actions'
                  )}
                >
                  {stateUpdating === 'closed' ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {mergeMethods.methods.map((method) => (
                  <DropdownMenuItem
                    key={method}
                    disabled={primaryMergeDisabled}
                    onSelect={() => void handleMerge(method)}
                  >
                    <GitMerge className="size-3.5" />
                    {mergeMethodLabel(method)}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={menuDisabled}
                  onSelect={() => void handleCloseReview()}
                >
                  <GitPullRequestClosed className="size-3.5" />
                  {t(
                    'auto.components.right.sidebar.HostedReviewActions.closeReview',
                    'Close {{review}}',
                    { review: shortLabel }
                  )}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </TooltipProvider>
        <HostedReviewActionError message={actionError} />
      </div>
    )
  }

  if (review.state === 'closed') {
    return (
      <ClosedReviewActions
        shortLabel={shortLabel}
        stateUpdating={stateUpdating}
        actionError={actionError}
        onReopenReview={() => void handleReopenReview()}
      />
    )
  }
  if (review.state === 'merged') {
    // Why: a merge can report failure yet land; the reread then shows merged and the write's error must stay visible.
    return (
      <div className="flex flex-col items-start gap-1.5">
        <MergedReviewActions
          isMainWorktree={worktree.isMainWorktree}
          isDeletingWorktree={isDeletingWorktree}
          onDeleteWorktree={handleDeleteWorktree}
        />
        <HostedReviewActionError message={actionError} />
      </div>
    )
  }

  return null
}
