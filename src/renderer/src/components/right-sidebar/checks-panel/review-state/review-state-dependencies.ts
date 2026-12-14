import type { ChecksPanelContextState } from './use-checks-panel-context-state'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'

export type ChecksPanelReviewStateInput = Pick<
  ChecksPanelContextState,
  | 'activeReview'
  | 'hostedReview'
  | 'isFolder'
  | 'linkedAzureDevOpsPR'
  | 'linkedBitbucketPR'
  | 'linkedGiteaPR'
  | 'linkedGitLabMR'
  | 'linkedPR'
  | 'linkedReviewNumber'
  | 'prRefreshStateNow'
> &
  Pick<
    ChecksPanelControllerState,
    | 'activeWorktree'
    | 'activeWorktreeId'
    | 'activeWorktreePath'
    | 'branch'
    | 'fetchUpstreamStatus'
    | 'gitStatusInvalidation'
    | 'gitStatusSnapshot'
    | 'hostedReviewCreationSnapshot'
    | 'localExecutionScope'
    | 'panelContextKey'
    | 'prGenerationRecords'
    | 'remoteStatusInvalidation'
    | 'repo'
    | 'repoConnectionId'
    | 'ownerTarget'
    | 'runtimeEnvironmentId'
    | 'settings'
    | 'updatePullRequestGenerationRecord'
  >
