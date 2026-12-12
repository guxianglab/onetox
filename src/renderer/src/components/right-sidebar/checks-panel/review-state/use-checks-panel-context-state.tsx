import { useCallback, useEffect, useState } from 'react'
import { useAppStore } from '@/store/index'
import { useNow } from '@/lib/window-activity/use-now'
import { isFolderRepo } from '../../../../../../shared/repository/repo-kind'
import { getHostedReviewCacheKey } from '@/store/slices/hosted-review/hosted-review-cache-identity'
import { isStaleMergedGitHubReviewForHead } from '@/store/slices/hosted-review/hosted-review-cache-state'
import { selectChecksPanelReview } from './checks-panel-review'
import type { HostedReviewInfo as ChecksPanelReview } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { isGitLabChecksPanelReview } from '../review-data/gitlab-review-client'
import { clearPendingPRCommentAiAck } from '../comments/pr-comments-ai-launch-ack'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'

type ChecksPanelContextStateInput = Pick<
  ChecksPanelControllerState,
  | 'activeWorktree'
  | 'activeWorktreeId'
  | 'branch'
  | 'claimedCommentResolutionRef'
  | 'commentResolutionLaunchAcceptedRef'
  | 'conflictSummaryRefreshKeyRef'
  | 'createPrInFlightRef'
  | 'panelContextKey'
  | 'panelContextKeyRef'
  | 'pendingCommentResolutionRef'
  | 'pollIntervalRef'
  | 'prevChecksRef'
  | 'refreshContextKeyRef'
  | 'refreshInFlightRef'
  | 'refreshRequestKeyRef'
  | 'repo'
  | 'settings'
  | 'setAgentComposerState'
  | 'setChecksLoading'
  | 'setCommentResolutionAckBusyNow'
  | 'setCommentsLoading'
  | 'setConflictDetailsRefreshing'
  | 'setCreatePrError'
  | 'setEditingTitle'
  | 'setEmptyRefreshing'
  | 'setGitStatusProbeErrorContextKey'
  | 'setGitStatusRefreshNonce'
  | 'setGitStatusSnapshot'
  | 'setHostedReviewCreationSnapshot'
  | 'setIsCreatingPr'
  | 'setIsPublishingBranch'
  | 'setIsRefreshing'
  | 'setTitleDraft'
  | 'setTitleSaving'
  | 'titleInputFocusTimerRef'
  | 'gitStatusSnapshotRetryTimerRef'
>

export function useChecksPanelContextState(model: ChecksPanelContextStateInput) {
  const {
    activeWorktree,
    activeWorktreeId,
    branch,
    claimedCommentResolutionRef,
    commentResolutionLaunchAcceptedRef,
    conflictSummaryRefreshKeyRef,
    createPrInFlightRef,
    panelContextKey,
    pendingCommentResolutionRef,
    pollIntervalRef,
    prevChecksRef,
    refreshContextKeyRef,
    refreshInFlightRef,
    refreshRequestKeyRef,
    repo,
    settings,
    setAgentComposerState,
    setChecksLoading,
    setCommentResolutionAckBusyNow,
    setCommentsLoading,
    setConflictDetailsRefreshing,
    setCreatePrError,
    setEditingTitle,
    setEmptyRefreshing,
    setGitStatusProbeErrorContextKey,
    setGitStatusRefreshNonce,
    setGitStatusSnapshot,
    setHostedReviewCreationSnapshot,
    setIsCreatingPr,
    setIsPublishingBranch,
    setIsRefreshing,
    setTitleDraft,
    setTitleSaving,
    titleInputFocusTimerRef,
    gitStatusSnapshotRetryTimerRef
  } = model
  const clearTitleInputFocusTimer = useCallback((): void => {
    if (titleInputFocusTimerRef.current !== null) {
      clearTimeout(titleInputFocusTimerRef.current)
      titleInputFocusTimerRef.current = null
    }
  }, [titleInputFocusTimerRef])

  const setChecksPanelContentRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (node === null) {
        clearTitleInputFocusTimer()
      }
    },
    [clearTitleInputFocusTimer]
  )

  // Reset during render for the same paint; key-based remounting caused Windows IPC storms.
  const [prevPanelContextKey, setPrevPanelContextKey] = useState(panelContextKey)
  // Eligibility expires on wall time; tick while this mounted panel is open.
  const panelClockNow = useNow(30_000)
  if (panelContextKey !== prevPanelContextKey) {
    setPrevPanelContextKey(panelContextKey)
    setEditingTitle(false)
    setTitleDraft('')
    setTitleSaving(false)
    clearTitleInputFocusTimer()
    // Each section's own read owner resets its results when its read inputs change (checks timer,
    // comments effect); a push-target-only change keeps them, since no read would settle a reset.
    setChecksLoading(false)
    setCommentsLoading(false)
    setIsRefreshing(false)
    setEmptyRefreshing(false)
    setConflictDetailsRefreshing(false)
    createPrInFlightRef.current = null
    setIsCreatingPr(false)
    setCreatePrError(null)
    setIsPublishingBranch(false)
    setAgentComposerState(null)
    // Accepted launches retain their snapshot; clear only unaccepted queues, with ref writes deferred to the context effect.
    if (!commentResolutionLaunchAcceptedRef.current) {
      setCommentResolutionAckBusyNow(false)
      clearPendingPRCommentAiAck()
    }
    setHostedReviewCreationSnapshot(null)
    setGitStatusSnapshot(null)
    setGitStatusProbeErrorContextKey(null)
    setGitStatusRefreshNonce((value) => value + 1)
    pollIntervalRef.current = 30_000
    prevChecksRef.current = ''
    conflictSummaryRefreshKeyRef.current = null
    refreshInFlightRef.current = false
    refreshRequestKeyRef.current = null
    if (gitStatusSnapshotRetryTimerRef.current) {
      clearTimeout(gitStatusSnapshotRetryTimerRef.current)
      gitStatusSnapshotRetryTimerRef.current = null
    }
  }

  const isFolder = repo ? isFolderRepo(repo) : false
  const hostedReviewCacheKey =
    repo && branch
      ? getHostedReviewCacheKey(
          repo.path,
          branch,
          settings,
          repo.id,
          repo.connectionId,
          repo.executionHostId,
          true
        )
      : ''
  const refreshContextKey = `${activeWorktreeId ?? ''}::${hostedReviewCacheKey}::${branch}`
  if (refreshContextKey !== refreshContextKeyRef.current) {
    refreshContextKeyRef.current = refreshContextKey
    refreshRequestKeyRef.current = null
  }
  const hostedReviewEntryData = useAppStore((s) =>
    hostedReviewCacheKey ? (s.hostedReviewCache[hostedReviewCacheKey]?.data ?? null) : null
  )
  // A merged review cached before HEAD moved is not this branch's review; it would block Create as "already exists".
  const hostedReview = isStaleMergedGitHubReviewForHead(
    { data: hostedReviewEntryData },
    activeWorktree?.head
  )
    ? null
    : hostedReviewEntryData
  const linkedReviewNumber =
    activeWorktree?.linkedPR ??
    activeWorktree?.linkedGitLabMR ??
    activeWorktree?.linkedBitbucketPR ??
    activeWorktree?.linkedAzureDevOpsPR ??
    activeWorktree?.linkedGiteaPR ??
    null
  const linkedPR = activeWorktree?.linkedPR ?? null
  const suppressedGitHubPR = activeWorktree?.suppressedGitHubPR ?? null
  const linkedGitLabMR = activeWorktree?.linkedGitLabMR ?? null
  const linkedBitbucketPR = activeWorktree?.linkedBitbucketPR ?? null
  const linkedAzureDevOpsPR = activeWorktree?.linkedAzureDevOpsPR ?? null
  const linkedGiteaPR = activeWorktree?.linkedGiteaPR ?? null
  const activeReview: ChecksPanelReview | null = selectChecksPanelReview({
    hostedReview,
    pr: null,
    linkedPR,
    suppressedGitHubPR,
    linkedGitLabMR,
    linkedBitbucketPR,
    linkedAzureDevOpsPR,
    linkedGiteaPR
  })
  const activeGitLabReview = isGitLabChecksPanelReview(activeReview) ? activeReview : null
  const isGitLabReviewContext = Boolean(activeGitLabReview || linkedGitLabMR !== null)
  const activeConflictReview = activeReview?.mergeable === 'CONFLICTING' ? activeReview : null

  // Clear unaccepted payload refs in the effect to keep render pure.
  useEffect(() => {
    if (commentResolutionLaunchAcceptedRef.current) {
      return
    }
    pendingCommentResolutionRef.current = null
    claimedCommentResolutionRef.current = null
  }, [
    panelContextKey,
    claimedCommentResolutionRef,
    commentResolutionLaunchAcceptedRef,
    pendingCommentResolutionRef
  ])

  return {
    clearTitleInputFocusTimer,
    setChecksPanelContentRef,
    prevPanelContextKey,
    prRefreshStateNow: panelClockNow,
    isFolder,
    hostedReviewCacheKey,
    refreshContextKey,
    hostedReview,
    linkedReviewNumber,
    linkedPR,
    suppressedGitHubPR,
    linkedGitLabMR,
    linkedBitbucketPR,
    linkedAzureDevOpsPR,
    linkedGiteaPR,
    activeReview,
    activeGitLabReview,
    isGitLabReviewContext,
    activeConflictReview
  }
}

export type ChecksPanelContextState = ReturnType<typeof useChecksPanelContextState>
