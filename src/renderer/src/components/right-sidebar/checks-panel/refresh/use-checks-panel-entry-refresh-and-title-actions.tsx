import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'
import React, { useCallback, useEffect, useRef } from 'react'
import { refreshHostedReviewCard } from '@/store/slices/hosted-review/hosted-review-card-refresh'
import { toast } from 'sonner'

import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'
import type { ChecksPanelPollingState } from './use-checks-panel-polling'
import { translate } from '@/i18n/i18n'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'

type ChecksPanelEntryRefreshAndTitleActionsInput = Pick<
  ChecksPanelContextState,
  | 'activeGitLabReview'
  | 'activeReview'
  | 'clearTitleInputFocusTimer'
  | 'hostedReviewCacheKey'
  | 'isFolder'
  | 'isGitLabReviewContext'
  | 'linkedGiteaPR'
  | 'linkedGitLabMR'
> &
  Pick<
    ChecksPanelControllerState,
    | 'activeWorktree'
    | 'activeWorktreeId'
    | 'branch'
    | 'fetchHostedReviewForBranch'
    | 'isPanelVisible'
    | 'mountedRef'
    | 'panelContextKey'
    | 'panelContextKeyRef'
    | 'repo'
    | 'setEditingTitle'
    | 'setTitleDraft'
    | 'setTitleSaving'
    | 'titleDraft'
    | 'titleInputFocusTimerRef'
    | 'titleInputRef'
  > &
  Pick<ChecksPanelPollingState, 'fetchGitLabDetails'>

export function useChecksPanelEntryRefreshAndTitleActions(
  model: ChecksPanelEntryRefreshAndTitleActionsInput
) {
  const {
    activeGitLabReview,
    activeReview,
    activeWorktree,
    activeWorktreeId,
    branch,
    clearTitleInputFocusTimer,
    fetchGitLabDetails,
    fetchHostedReviewForBranch,
    hostedReviewCacheKey,
    isFolder,
    isPanelVisible,
    linkedGiteaPR,
    linkedGitLabMR,
    mountedRef,
    panelContextKey,
    panelContextKeyRef,
    repo,
    setEditingTitle,
    setTitleDraft,
    setTitleSaving,
    titleDraft,
    titleInputFocusTimerRef,
    titleInputRef
  } = model
  const handleEntryRefresh = useCallback(() => {
    if (!repo || !branch || !activeWorktreeId) {
      return
    }
    // Tab entry is automatic: force only panes already known stale.
    void fetchHostedReviewForBranch(repo.path, branch, {
      force: true,
      repoId: repo.id,
      repoOwnerExecutionHostId: getRepoExecutionHostId(repo),
      currentHeadOid: activeWorktree?.head ?? null,
      linkedGitLabMR,
      linkedGiteaPR
    })
    // Entering the tab is a user act: it may start a stopped WSL distro (E9).
    if (activeGitLabReview) {
      void fetchGitLabDetails()
    }
  }, [
    activeGitLabReview,
    activeWorktree?.head,
    activeWorktreeId,
    branch,
    fetchGitLabDetails,
    fetchHostedReviewForBranch,
    linkedGiteaPR,
    linkedGitLabMR,
    repo
  ])

  // Check freshness on tab entry to catch external changes before TTL expiry; see docs/refresh-on-checks-tab.md.
  const entryKey =
    isPanelVisible && repo && !isFolder && branch
      ? `${activeWorktreeId ?? ''}::${hostedReviewCacheKey}`
      : ''
  const lastEntryKeyRef = useRef<string>('')
  useEffect(() => {
    if (!entryKey) {
      // Reset on hide so closing/reopening the same review still reevaluates freshness.
      lastEntryKeyRef.current = ''
      return
    }
    if (lastEntryKeyRef.current === entryKey) {
      return
    }
    lastEntryKeyRef.current = entryKey
    handleEntryRefresh()
  }, [entryKey, handleEntryRefresh])

  const refreshHostedReviewAfterMutation = useCallback(async () => {
    if (!repo || !branch) {
      return
    }
    // The read must start after the write rather than join an older poll; its failure is not the write's.
    // Details read the panel's live model, so a write that settles after a repo/link switch must not reuse its MR number.
    const requestContextKey = panelContextKey
    const isRequestCurrent = (): boolean => panelContextKeyRef.current === requestContextKey
    if (activeReview?.provider === 'gitlab') {
      const refreshedReview = await refreshHostedReviewCard(fetchHostedReviewForBranch, {
        repoPath: repo.path,
        repoId: repo.id,
        repoOwnerExecutionHostId: getRepoExecutionHostId(repo),
        branch,
        currentHeadOid: activeWorktree?.head ?? null,
        userRefresh: true,
        linkedGitLabMR,
        linkedGiteaPR
      }).catch(() => null)
      const refreshedGitLabReview =
        refreshedReview?.provider === 'gitlab' ? refreshedReview : activeGitLabReview
      if (refreshedGitLabReview) {
        await fetchGitLabDetails({
          mrNumberOverride: refreshedGitLabReview.number,
          headShaOverride: refreshedGitLabReview.headSha,
          projectRefOverride: refreshedGitLabReview.gitlabProject,
          // Why: not commitAsCurrent — an old or fallback MR must not claim the review the panel now shows; the
          // result-key check lets details land only on the selected review, and a new selection loads its own.
          isRequestCurrent
        })
      }
    }
  }, [
    activeGitLabReview,
    activeReview?.provider,
    activeWorktree?.head,
    branch,
    fetchGitLabDetails,
    fetchHostedReviewForBranch,
    linkedGiteaPR,
    linkedGitLabMR,
    panelContextKey,
    panelContextKeyRef,
    repo
  ])

  const handleStartEdit = useCallback(() => {
    if (!activeReview) {
      return
    }
    setTitleDraft(activeReview.title)
    setEditingTitle(true)
    clearTitleInputFocusTimer()
    titleInputFocusTimerRef.current = setTimeout(() => {
      titleInputFocusTimerRef.current = null
      titleInputRef.current?.focus()
    }, 0)
  }, [
    activeReview,
    clearTitleInputFocusTimer,
    setEditingTitle,
    titleInputFocusTimerRef,
    setTitleDraft,
    titleInputRef.current
  ])

  const handleCancelEdit = useCallback(() => {
    clearTitleInputFocusTimer()
    setEditingTitle(false)
    setTitleDraft('')
  }, [clearTitleInputFocusTimer, setEditingTitle, setTitleDraft])

  const handleSaveTitle = useCallback(async () => {
    const nextTitle = titleDraft.trim()
    if (!repo || !activeReview || !nextTitle || nextTitle === activeReview.title) {
      clearTitleInputFocusTimer()
      setEditingTitle(false)
      return
    }
    const failedMessage = translate(
      'taskProviders.linear.titleUpdateFailed',
      'Failed to update title'
    )
    const requestContextKey = panelContextKey
    let saved = false
    setTitleSaving(true)
    try {
      if (activeReview.provider === 'gitlab') {
        const selector = {
          repoPath: repo.path,
          repoId: repo.id,
          repoOwnerExecutionHostId: forgeOwnerHostIdForWorkspace(repo, activeWorktree)
        }
        const result = await gitLabApiFor(selector).updateMR({
          ...selector,
          iid: activeReview.number,
          projectRef: activeReview.gitlabProject,
          updates: { title: nextTitle }
        })
        saved = result.ok
        if (!result.ok) {
          toast.error(codeHostErrorText(result))
        }
      } else {
        saved = false
        toast.error(failedMessage)
      }
    } catch {
      toast.error(failedMessage)
    } finally {
      clearTitleInputFocusTimer()
      // Why: the panel may show another review by now, whose own edit must stay open.
      if (mountedRef.current && panelContextKeyRef.current === requestContextKey) {
        setTitleSaving(false)
        if (saved) {
          setEditingTitle(false)
        }
      }
      await refreshHostedReviewAfterMutation().catch(() => {})
    }
  }, [
    activeReview,
    activeWorktree,
    repo,
    titleDraft,
    refreshHostedReviewAfterMutation,
    clearTitleInputFocusTimer,
    mountedRef,
    panelContextKey,
    panelContextKeyRef,
    setEditingTitle,
    setTitleSaving
  ])

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        void handleSaveTitle()
      } else if (e.key === 'Escape') {
        handleCancelEdit()
      }
    },
    [handleSaveTitle, handleCancelEdit]
  )
  return {
    refreshHostedReviewAfterMutation,
    handleStartEdit,
    handleCancelEdit,
    handleSaveTitle,
    handleTitleKeyDown
  }
}

export type ChecksPanelEntryRefreshAndTitleActionsState = ReturnType<
  typeof useChecksPanelEntryRefreshAndTitleActions
>
