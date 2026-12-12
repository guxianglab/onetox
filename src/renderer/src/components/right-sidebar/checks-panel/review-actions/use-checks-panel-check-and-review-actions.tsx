import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import React, { useCallback } from 'react'
import { toast } from 'sonner'
import {
  buildFixBrokenChecksPrompt,
  collectFixChecksPromptDetails,
  getBrokenChecks
} from '../../../../../../shared/source-control/checks/pr-checks-fix-prompt'

import { loadGitLabJobLogDetails } from '@/runtime/repository-gitlab/gitlab-job-trace-client'
import { startFixChecksAgent } from '@/lib/source-control/checks/fix-checks-agent-launch'
import { openChecksPanelHostedReviewUrl } from './checks-panel-hosted-review-click-routing'
import { isMacPlatform } from '../../../terminal-pane/links/terminal-link-open-hints'
import { translate } from '@/i18n/i18n'
import type { ChecksPanelCheckAndReviewActionsInput } from './check-and-review-action-dependencies'
import { useChecksPanelReviewLinkActions } from './use-checks-panel-review-link-actions'
import { runWithFinally } from '@/lib/run-with-finally'

export function useChecksPanelCheckAndReviewActions(model: ChecksPanelCheckAndReviewActionsInput) {
  const {
    activeReview,
    activeWorktree,
    activeWorktreeId,
    checks,
    gitLabPipelineCheck,
    gitLabProjectRefRef,
    isCurrentAsyncResult,
    isFixingChecksWithAI,
    repo,
    setIsFixingChecksWithAI,
    sourceControlAiActionsVisible,
    stateRequestKey
  } = model
  const handleFixChecksWithAI = useCallback(async (): Promise<void> => {
    if (
      !sourceControlAiActionsVisible ||
      isFixingChecksWithAI ||
      !activeWorktreeId ||
      !activeReview ||
      !repo
    ) {
      return
    }
    // A failed parent pipeline joins the prompt by name and link; it has no job log to load.
    const fixChecks = gitLabPipelineCheck ? [gitLabPipelineCheck, ...checks] : checks
    const broken = getBrokenChecks(fixChecks)
    if (broken.length === 0) {
      toast.message(
        translate(
          'auto.components.right.sidebar.ChecksPanel.5594400d73',
          'No broken checks to fix.'
        )
      )
      return
    }
    const requestKey = stateRequestKey
    setIsFixingChecksWithAI(true)
    await runWithFinally(
      async () => {
        const checkRunDetailsByCheckKey = await collectFixChecksPromptDetails(
          fixChecks,
          async (check) => {
            if (!check.gitlabJobId) {
              return null
            }
            try {
              // Give GitLab fix prompts the same failure logs as the sidebar, not just check names.
              return await loadGitLabJobLogDetails({
                repoPath: repo.path,
                repoId: repo.id,
                repoOwnerExecutionHostId: forgeOwnerHostIdForWorkspace(repo, activeWorktree),
                check,
                projectRef: gitLabProjectRefRef.current
              })
            } catch {
              console.warn('[ChecksPanel] failed to load check details for AI fix prompt')
              return null
            }
          }
        )
        if (!isCurrentAsyncResult(requestKey)) {
          return
        }
        const basePrompt = buildFixBrokenChecksPrompt({
          reviewKind: activeReview.provider === 'gitlab' ? 'MR' : 'PR',
          reviewNumber: activeReview.number,
          reviewTitle: activeReview.title,
          reviewUrl: activeReview.url,
          checks: fixChecks,
          checkRunDetailsByCheckKey
        })
        const started = await startFixChecksAgent({
          repoId: repo.id,
          basePrompt,
          worktreeId: activeWorktreeId,
          groupId: activeWorktreeId,
          launchSource: 'task_page'
        })
        if (started) {
          toast.success(
            translate(
              'auto.components.right.sidebar.ChecksPanel.2ef90c9819',
              'Started an AI agent for the broken checks.'
            )
          )
        }
      },
      () => setIsFixingChecksWithAI(false)
    )
  }, [
    activeReview,
    activeWorktreeId,
    checks,
    gitLabPipelineCheck,
    isCurrentAsyncResult,
    isFixingChecksWithAI,
    repo,
    activeWorktree,
    sourceControlAiActionsVisible,
    stateRequestKey,
    setIsFixingChecksWithAI,
    gitLabProjectRefRef
  ])

  const handleOpenPR = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (activeReview?.url) {
        // Use shared link routing for in-app settings and the Shift+Cmd/Ctrl escape hatch.
        openChecksPanelHostedReviewUrl({
          url: activeReview.url,
          event: event.nativeEvent,
          isMac: isMacPlatform(),
          worktreeId: activeWorktreeId
        })
      }
    },
    [activeReview, activeWorktreeId]
  )

  const { handleUnlinkReview, handleLinkAnotherReview } = useChecksPanelReviewLinkActions(model)
  return {
    handleFixChecksWithAI,
    handleOpenPR,
    handleUnlinkReview,
    handleLinkAnotherReview
  }
}

export type ChecksPanelCheckAndReviewActionsState = ReturnType<
  typeof useChecksPanelCheckAndReviewActions
>
