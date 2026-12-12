import { useAgentMenuObservation } from '@/components/agent/launch-menu/use-new-tab-agent-menu-rows'
import { useAgentDetectionTargetForWorktree } from '@/lib/agent-session/launch/inventory/useAgentDetectionTarget'
import { resolveChecksActionAgent } from '@/lib/source-control/ai/source-control-agent-picker'
import type { SourceControlActionId } from '../../../../../../shared/source-control/ai/recipes/source-control-ai-actions'
import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'
import {
  markPRCommentThreadResolved,
  restorePRCommentThreadSnapshot
} from '@/lib/source-control/review/comments/pr-comment-thread-resolution'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'
import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelReviewState } from '../review-state/use-checks-panel-review-state'
import { resolveGitLabMRDiscussionForChecks } from '../review-data/gitlab-review-client'
import { clearPendingPRCommentAiAck } from './pr-comments-ai-launch-ack'
import type { PRComment } from '../../../../../../shared/source-control/hosted-review/comment-types'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import { worktreeLaunchWorkspace } from '@/lib/agent-session/launch/routing/agent-launch-route-input'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import { errorMessage } from '../../../../../../shared/errors/error-message'
import type { GitLabDiscussionResolveResult } from '../../../../../../shared/gitlab/gitlab-types'

type ChecksPanelCommentResolutionInput = Pick<
  ChecksPanelControllerState,
  | 'activeWorktree'
  | 'activeWorktreeId'
  | 'claimedCommentResolutionRef'
  | 'commentResolutionAckBusy'
  | 'commentsLoading'
  | 'detectedAgentIds'
  | 'pendingCommentResolutionRef'
  | 'repo'
  | 'setAgentComposerState'
  | 'setComments'
  | 'settings'
  | 'commentResolutionLaunchAcceptedRef'
> &
  Pick<ChecksPanelContextState, 'activeGitLabReview' | 'activeReview'> &
  Pick<ChecksPanelReviewState, 'sourceControlAiActionsVisible'>

export function useChecksPanelCommentResolution(model: ChecksPanelCommentResolutionInput) {
  const t = useTranslate()
  const {
    activeGitLabReview,
    activeReview,
    activeWorktree,
    activeWorktreeId,
    commentResolutionAckBusy,
    commentsLoading,
    detectedAgentIds,
    pendingCommentResolutionRef,
    claimedCommentResolutionRef,
    repo,
    setAgentComposerState,
    setComments,
    sourceControlAiActionsVisible,
    commentResolutionLaunchAcceptedRef
  } = model
  const handleResolve = useCallback(
    async (
      threadId: string,
      resolve: boolean,
      options: { notifyOnFailure?: boolean } = {}
    ): Promise<boolean> => {
      const notifyOnFailure = options.notifyOnFailure !== false
      const rollbackThread = (previousThreadComments: PRComment[]): void => {
        setComments((prev) => restorePRCommentThreadSnapshot(prev, previousThreadComments))
      }
      if (repo && activeGitLabReview) {
        let previousThreadComments: PRComment[] = []
        let result: GitLabDiscussionResolveResult
        try {
          const repoOwnerExecutionHostId = forgeOwnerHostIdForWorkspace(repo, activeWorktree)
          setComments((prev) => {
            previousThreadComments = prev.filter((comment) => comment.threadId === threadId)
            return markPRCommentThreadResolved(prev, threadId, resolve)
          })
          result = await resolveGitLabMRDiscussionForChecks({
            repoPath: repo.path,
            repoId: repo.id,
            iid: activeGitLabReview.number,
            discussionId: threadId,
            resolved: resolve,
            repoOwnerExecutionHostId,
            projectRef: activeGitLabReview.gitlabProject
          })
        } catch (error) {
          result = { ok: false, error: errorMessage(error) }
        }
        if (!result.ok) {
          if (previousThreadComments.length > 0) {
            rollbackThread(previousThreadComments)
          }
          if (notifyOnFailure) {
            toast.error(codeHostErrorText(result))
          }
          return false
        }
        return true
      }
      return false
    },
    [activeGitLabReview, activeWorktree, repo, setComments]
  )

  const canTargetPRComments = Boolean(repo && activeGitLabReview)
  const commentsDisabledReason = canTargetPRComments
    ? undefined
    : t(
        'auto.components.right.sidebar.checks.panel.content.commentingRequiresGitHubPrTarget',
        'Commenting requires a repository review target.'
      )
  const workspace = worktreeLaunchWorkspace(activeWorktreeId ?? '')
  const observation = useAgentMenuObservation(
    activeWorktreeId,
    sourceControlAiActionsVisible,
    useAgentDetectionTargetForWorktree(activeWorktreeId)
  )
  const launchState = useAppStore.getState()
  const noAgentFor = (actionId: SourceControlActionId): boolean =>
    !observation.preferencesPending &&
    detectedAgentIds != null &&
    resolveChecksActionAgent(
      launchState,
      actionId,
      repo?.id,
      workspace,
      detectedAgentIds,
      observation.preferences
    ) == null
  const noEnabledAgentKnown = noAgentFor('resolveConflicts')
  const actionDisabledReason = (actionId: SourceControlActionId): string | undefined =>
    !activeWorktreeId
      ? t(
          'auto.components.right.sidebar.checks.panel.content.selectWorkspaceBeforeAiAction',
          'Select a workspace before launching an AI action.'
        )
      : noAgentFor(actionId)
        ? t(
            'auto.components.right.sidebar.source.control.ai.recovery.launch.9bbd9077a2',
            'No enabled AI agents. Configure agents in Settings.'
          )
        : undefined
  const aiActionDisabledReason = actionDisabledReason('resolveConflicts')
  const fixChecksDisabledReason = actionDisabledReason('fixChecks')
  useEffect(() => {
    if (!sourceControlAiActionsVisible) {
      setAgentComposerState(null)
      pendingCommentResolutionRef.current = null
      claimedCommentResolutionRef.current = null
      commentResolutionLaunchAcceptedRef.current = false
      clearPendingPRCommentAiAck()
    }
  }, [
    sourceControlAiActionsVisible,
    claimedCommentResolutionRef,
    pendingCommentResolutionRef,
    commentResolutionLaunchAcceptedRef,
    setAgentComposerState
  ])
  const resolveCommentsWithAIDisabledReason = commentResolutionAckBusy
    ? 'Still finishing the previous comment launch.'
    : commentsLoading
      ? 'Comments are still loading.'
      : actionDisabledReason('resolveComments')
        ? actionDisabledReason('resolveComments')
        : !activeReview
          ? 'Open a PR or MR before launching an AI action.'
          : !repo
            ? 'Select a repository before launching an AI action.'
            : activeReview.provider === 'gitlab' && !activeGitLabReview
              ? 'Open a GitLab MR before resolving comments.'
              : undefined
  return {
    handleResolve,
    canTargetPRComments,
    commentsDisabledReason,
    detectedAgentsForAI: detectedAgentIds,
    noEnabledAgentKnown,
    aiActionDisabledReason,
    fixChecksDisabledReason,
    resolveCommentsWithAIDisabledReason
  }
}

export type ChecksPanelCommentResolutionState = ReturnType<typeof useChecksPanelCommentResolution>
