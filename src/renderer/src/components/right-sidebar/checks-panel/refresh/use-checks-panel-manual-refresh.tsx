import { useCallback } from 'react'
import { getRuntimeGitStatus } from '@/runtime/source-control/git/runtime-git-status-client'
import { getRuntimeGitUpstreamStatus } from '@/runtime/source-control/git/runtime-git-sync-client'
import { resolveWorktreeGitCopyNow } from '@/lib/workspace/ownership/worktree-git-copy'
import {
  hasChecksPanelGitStatusBranchChanged,
  readChecksPanelRefreshGitIdentitySnapshot,
  shouldCommitChecksPanelGitStatusSnapshot
} from './checks-panel-git-status-snapshot'

import {
  checksPanelManualRefreshProvider,
  refreshChecksPanelHostedReview,
  useChecksPanelManualRefreshFailure
} from './hosted-review-manual-refresh'
import { translate } from '@/i18n/i18n'
import type { ChecksPanelManualRefreshInput } from './manual-refresh-dependencies'
import { runWithFinally } from '@/lib/run-with-finally'

// The manual Refresh is a user act: it may start a stopped WSL distro (E9).
const MANUAL_STATUS_READ = { admissionTier: 'interactive', wakeWslDistro: true } as const
export function useChecksPanelManualRefresh(model: ChecksPanelManualRefreshInput) {
  const {
    activeConnectionId,
    activeWorktreeId,
    activeWorktreePath,
    activeWorktreePushTarget,
    branch,
    gitStatusSnapshot,
    hostedReviewCacheKey,
    isFolder,
    ownerCopyHostId,
    ownerTarget,
    panelContextKey,
    panelContextKeyRef,
    refreshInFlightRef,
    refreshRequestKeyRef,
    repo,
    setEligibilityRefreshNonce,
    setIsRefreshing,
    updateWorktreeGitIdentity
  } = model
  const { manualRefreshError, setManualFailure } = useChecksPanelManualRefreshFailure(
    panelContextKey,
    hostedReviewCacheKey
  )
  const handleRefresh = useCallback(async () => {
    if (!repo || !branch) {
      return
    }
    if (refreshInFlightRef.current) {
      return
    }
    // Latch before render disables the button so double-clicks cannot duplicate Git subprocesses.
    refreshInFlightRef.current = true
    const refreshRequestKey = `${activeWorktreeId ?? ''}::${hostedReviewCacheKey}::${branch}::${Date.now()}::${Math.random()}`
    refreshRequestKeyRef.current = refreshRequestKey
    const isCurrentRequest = (): boolean =>
      refreshRequestKeyRef.current === refreshRequestKey &&
      panelContextKeyRef.current === panelContextKey
    const refreshProvider = checksPanelManualRefreshProvider(model)
    let refreshOutcome = 'started'
    setIsRefreshing(true)
    await runWithFinally(
      async () => {
        try {
          if (activeWorktreeId && activeWorktreePath && !isFolder && ownerTarget) {
            // Why one resolution: a same-path twin must not get this copy's transport, SSH target or answer.
            const copy = resolveWorktreeGitCopyNow(activeWorktreeId, ownerCopyHostId)
            const ownerHostId = copy?.hostId ?? null
            const snapshotIdentity = readChecksPanelRefreshGitIdentitySnapshot({
              snapshot: gitStatusSnapshot,
              contextKey: panelContextKey,
              currentBranch: branch
            })
            if (snapshotIdentity.kind === 'changed') {
              updateWorktreeGitIdentity(
                activeWorktreeId,
                { head: snapshotIdentity.head, branch: snapshotIdentity.branch },
                ownerHostId
              )
              // A discovered terminal branch switch must restart branch-keyed effects rather than refresh old review data.
              refreshOutcome = 'branch-changed'
              return
            }
            try {
              const statusContext = {
                target: copy?.transport ?? ownerTarget,
                worktreeId: activeWorktreeId,
                worktreePath: activeWorktreePath,
                connectionId: copy ? copy.connectionId : (activeConnectionId ?? undefined)
              }
              const status = await getRuntimeGitStatus(statusContext, MANUAL_STATUS_READ)
              const observedBranch = status.branch ?? (status.head ? null : undefined)
              updateWorktreeGitIdentity(
                activeWorktreeId,
                { head: status.head, branch: observedBranch },
                ownerHostId
              )
              if (
                observedBranch !== undefined &&
                hasChecksPanelGitStatusBranchChanged({
                  observedBranch,
                  currentBranch: branch
                })
              ) {
                // A discovered terminal branch switch must restart branch-keyed effects rather than refresh old review data.
                refreshOutcome = 'branch-changed'
                return
              }
              let freshRemoteStatus = status.upstreamStatus
              if (activeWorktreePushTarget) {
                freshRemoteStatus = await getRuntimeGitUpstreamStatus(
                  statusContext,
                  activeWorktreePushTarget
                )
              } else if (
                !freshRemoteStatus ||
                (freshRemoteStatus.ahead > 0 &&
                  freshRemoteStatus.behind > 0 &&
                  freshRemoteStatus.behindCommitsArePatchEquivalent === undefined)
              ) {
                freshRemoteStatus = await getRuntimeGitUpstreamStatus(statusContext)
              }
              if (
                isCurrentRequest() &&
                shouldCommitChecksPanelGitStatusSnapshot(
                  panelContextKeyRef.current,
                  panelContextKey
                )
              ) {
                // Reuse this click's status read to refresh Publish/Create eligibility.
                setEligibilityRefreshNonce((value) => value + 1)
              }
            } catch (error) {
              console.warn('[ChecksPanel] pre-refresh git identity refresh failed', error)
            }
          }
          refreshOutcome = await refreshChecksPanelHostedReview(
            model,
            refreshProvider,
            isCurrentRequest
          )
        } catch {
          refreshOutcome = 'error'
          setManualFailure(
            translate(
              'auto.components.right.sidebar.checksPanel.refreshFailed',
              'Failed to refresh the review.'
            )
          )
        }
      },
      () => {
        if (isCurrentRequest()) {
          if (['review', 'no-review'].includes(refreshOutcome)) {
            setManualFailure(null)
          }
          refreshInFlightRef.current = false
          setIsRefreshing(false)
          // Rerun eligibility to clear resolved authentication errors even when Git state is unchanged.
          setEligibilityRefreshNonce((value) => value + 1)
        }
      }
    )
  }, [
    model,
    repo,
    branch,
    activeConnectionId,
    activeWorktreeId,
    activeWorktreePath,
    activeWorktreePushTarget,
    hostedReviewCacheKey,
    isFolder,
    gitStatusSnapshot,
    panelContextKey,
    ownerCopyHostId,
    ownerTarget,
    updateWorktreeGitIdentity,
    panelContextKeyRef,
    refreshRequestKeyRef,
    setEligibilityRefreshNonce,
    setIsRefreshing,
    setManualFailure,
    refreshInFlightRef
  ])
  return { handleRefresh, manualRefreshError }
}

export type ChecksPanelRefreshState = ReturnType<typeof useChecksPanelManualRefresh>
