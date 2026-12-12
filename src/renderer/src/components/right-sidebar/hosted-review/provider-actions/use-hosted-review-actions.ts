import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { GitHubPRMergeMethod } from '../../../../../../shared/source-control/hosted-review/pull-request-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { translate } from '@/i18n/i18n'
import { getHostedReviewStateChangeCopy } from './hosted-review-state-change-copy'
import { useReadyHostedReviewAction } from './use-ready-hosted-review-action'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'

export type HostedReviewActionInfo = Pick<
  HostedReviewInfo,
  'provider' | 'number' | 'state' | 'status' | 'mergeable'
> &
  Partial<
    Pick<
      HostedReviewInfo,
      | 'checksSummary'
      | 'reviewDecision'
      | 'autoMergeEnabled'
      | 'autoMergeAllowed'
      | 'mergeQueueRequired'
      | 'mergeStateStatus'
      | 'gitlabProject'
    >
  >

export function useHostedReviewActions({
  review,
  repo,
  isGitLab,
  shortLabel,
  reviewLabel,
  defaultMergeMethod,
  onRefreshReview
}: {
  review: HostedReviewActionInfo
  repo: Repo
  isGitLab: boolean
  shortLabel: string
  reviewLabel: string
  defaultMergeMethod: GitHubPRMergeMethod
  onRefreshReview: () => Promise<void>
}): {
  merging: boolean
  readying: boolean
  stateUpdating: 'open' | 'closed' | null
  actionError: string | null
  handleMerge: (method?: GitHubPRMergeMethod) => Promise<void>
  handleMarkReadyForReview: () => Promise<void>
  handleCloseReview: () => Promise<void>
  handleReopenReview: () => Promise<void>
} {
  const confirm = useConfirmationDialog()
  const [merging, setMerging] = useState(false)
  const [stateUpdating, setStateUpdating] = useState<'open' | 'closed' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const { readying, handleMarkReadyForReview } = useReadyHostedReviewAction({
    reviewNumber: review.number,
    gitlabProject: review.gitlabProject,
    repo,
    isGitLab,
    shortLabel,
    reviewLabel,
    onRefreshReview,
    setActionError
  })

  const handleMerge = useCallback(
    async (method: GitHubPRMergeMethod = defaultMergeMethod) => {
      // Review writes are implemented for GitLab; other providers surface state read-only here.
      if (!isGitLab) {
        return
      }
      setMerging(true)
      setActionError(null)
      try {
        const result = await gitLabApiFor({
          repoPath: repo.path,
          repoOwnerExecutionHostId: getRepoExecutionHostId(repo)
        }).mergeMR({
          repoPath: repo.path,
          repoId: repo.id,
          iid: review.number,
          projectRef: review.gitlabProject,
          method
        })
        if (!result.ok) {
          setActionError(codeHostErrorText(result))
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Merge failed')
      } finally {
        setMerging(false)
        await onRefreshReview().catch(() => {})
      }
    },
    [isGitLab, defaultMergeMethod, onRefreshReview, repo, review.gitlabProject, review.number]
  )

  const handleReviewStateChange = useCallback(
    async (nextState: 'open' | 'closed') => {
      if (stateUpdating || !isGitLab) {
        return
      }
      const isClosing = nextState === 'closed'
      const reviewRef = `${shortLabel} !${review.number}`
      const copy = getHostedReviewStateChangeCopy(isClosing, reviewRef, reviewLabel)
      const confirmed = await confirm({
        title: copy.title,
        description: copy.description,
        confirmLabel: copy.confirmLabel,
        confirmVariant: isClosing ? 'destructive' : 'default'
      })
      if (!confirmed) {
        return
      }
      setStateUpdating(nextState)
      setActionError(null)
      try {
        const result = isClosing
          ? await gitLabApiFor({
              repoPath: repo.path,
              repoOwnerExecutionHostId: getRepoExecutionHostId(repo)
            }).closeMR({
              repoPath: repo.path,
              repoId: repo.id,
              iid: review.number,
              projectRef: review.gitlabProject
            })
          : await gitLabApiFor({
              repoPath: repo.path,
              repoOwnerExecutionHostId: getRepoExecutionHostId(repo)
            }).reopenMR({
              repoPath: repo.path,
              repoId: repo.id,
              iid: review.number,
              projectRef: review.gitlabProject
            })
        if (!result.ok) {
          const message = codeHostErrorText(result)
          setActionError(message)
          toast.error(message)
        } else {
          toast.success(
            isClosing
              ? translate(
                  'auto.components.right.sidebar.HostedReviewActions.closedToast',
                  '{{value0}} closed',
                  { value0: shortLabel }
                )
              : translate(
                  'auto.components.right.sidebar.HostedReviewActions.377269db6f',
                  '{{value0}} reopened',
                  { value0: shortLabel }
                )
          )
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : copy.failure
        setActionError(message)
        toast.error(message)
      } finally {
        setStateUpdating(null)
        await onRefreshReview().catch(() => {})
      }
    },
    [
      confirm,
      isGitLab,
      onRefreshReview,
      repo,
      review.gitlabProject,
      review.number,
      reviewLabel,
      shortLabel,
      stateUpdating
    ]
  )

  const handleCloseReview = useCallback(async () => {
    await handleReviewStateChange('closed')
  }, [handleReviewStateChange])

  const handleReopenReview = useCallback(async () => {
    await handleReviewStateChange('open')
  }, [handleReviewStateChange])

  return {
    merging,
    readying,
    stateUpdating,
    actionError,
    handleMerge,
    handleMarkReadyForReview,
    handleCloseReview,
    handleReopenReview
  }
}
