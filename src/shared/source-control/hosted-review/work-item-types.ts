import type { ClassifiedError } from '../../errors/classified-error'
import type { ExecutionHostId } from '../../execution-host/execution-host'
import type { PRCheckDetail } from './check-types'
import type { GitHubIssueTimelineItem, PRComment } from './comment-types'
import type {
  GitHubAssignableUser,
  GitHubPRFile,
  GitHubPRMergeMethodSettings,
  GitHubPRReviewSummary,
  PRMergeableState,
  PRReviewDecision,
  ProviderCheckSummary
} from './pull-request-types'
import type {
  GitHubRepositoryIdentity as GitHubOwnerRepo,
  GitHubRepositoryIdentity
} from './repository-identity'

export type GitHubWorkItem = {
  id: string
  type: 'issue' | 'pr'
  number: number
  title: string
  state: 'open' | 'closed' | 'merged' | 'draft'
  url: string
  labels: string[]
  updatedAt: string
  /** Cross-repo lists merge on it; older hosts omit it. */
  createdAt?: string
  author: string | null
  authorAvatarUrl?: string
  branchName?: string
  baseRefName?: string
  headSha?: string
  prRepo?: GitHubRepositoryIdentity
  apiHost?: string
  additions?: number
  deletions?: number
  changedFiles?: number
  commentCount?: number
  reviewDecision?: PRReviewDecision | null
  reviewRequests?: GitHubAssignableUser[]
  latestReviews?: GitHubPRReviewSummary[]
  assignees?: GitHubAssignableUser[]
  checksSummary?: ProviderCheckSummary
  mergeable?: PRMergeableState
  autoMergeEnabled?: boolean
  autoMergeAllowed?: boolean | null
  mergeQueueRequired?: boolean | null
  mergeMethodSettings?: GitHubPRMergeMethodSettings
  mergeStateStatus?: string | null
  maintainerCanModify?: boolean
  isCrossRepository?: boolean
  repoId: string
  repoHostId?: ExecutionHostId
}

export type GitHubWorkItemDetails = {
  item: Omit<GitHubWorkItem, 'repoId'>
  body: string
  bodyImageUrls?: Record<string, string>
  comments: PRComment[]
  timelineItems?: GitHubIssueTimelineItem[]
  headSha?: string
  baseSha?: string
  pullRequestId?: string
  checks?: PRCheckDetail[]
  files?: GitHubPRFile[]
  filesUnavailable?: boolean
  participants?: GitHubAssignableUser[]
  assignees?: string[]
}

/** Piggyback issue/PR sources on Tasks refresh to avoid another IPC round trip. Per-source failures preserve successful items;
 * render items alongside error banners (e.g. private upstream 403), never discard the other side’s success. */
export type ListWorkItemsResult<T> = {
  items: T[]
  sources: {
    ineligible?: true
    issues: GitHubOwnerRepo | null
    prs: GitHubOwnerRepo | null
    originCandidate?: GitHubOwnerRepo | null
    upstreamCandidate?: GitHubOwnerRepo | null
  }
  errors?: {
    issues?: ClassifiedError
    prs?: ClassifiedError
  }
  issueSourceFellBack?: true
}
