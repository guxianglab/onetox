import { useCallback } from 'react'
import { loadGitLabJobLogDetails } from '@/runtime/repository-gitlab/gitlab-job-trace-client'
import { forgeOwnerHostIdForWorkspace } from '@/runtime/source-control/forge/forge-credential-target'
import type {
  PRCheckDetail,
  PRCheckRunDetails
} from '../../../../../../shared/source-control/hosted-review/check-types'

import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'

type ChecksPanelReviewDataInput = Pick<ChecksPanelContextState, 'activeGitLabReview'> &
  Pick<ChecksPanelControllerState, 'repo' | 'activeWorktree' | 'gitLabProjectRefRef'>

export function useChecksPanelReviewData(model: ChecksPanelReviewDataInput) {
  const { repo, activeWorktree, gitLabProjectRefRef } = model
  const handleLoadCheckDetails = useCallback(
    (check: PRCheckDetail): Promise<PRCheckRunDetails | null> => {
      if (!repo) {
        return Promise.resolve(null)
      }
      // GitLab job logs load through the GitLab trace client; other providers have no inline details.
      if (!check.gitlabJobId) {
        return Promise.resolve(null)
      }
      return loadGitLabJobLogDetails({
        repoPath: repo.path,
        repoId: repo.id,
        repoOwnerExecutionHostId: forgeOwnerHostIdForWorkspace(repo, activeWorktree),
        check,
        projectRef: gitLabProjectRefRef.current
      })
    },
    [repo, activeWorktree, gitLabProjectRefRef]
  )
  // GitLab checks/comments read through the MR details read (the panel timer); its project ref
  // can be filled after render, so read the ref at call time.
  const getGitLabProjectRef = useCallback(() => gitLabProjectRefRef.current, [gitLabProjectRefRef])
  return { handleLoadCheckDetails, getGitLabProjectRef }
}

export type ChecksPanelReviewDataState = ReturnType<typeof useChecksPanelReviewData>
