import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import type {
  CreateStackedHostedReviewInput,
  CreateStackedHostedReviewResult
} from '../../shared/source-control/hosted-review/hosted-review-contracts'
import type { HostedReviewExecutionOptions } from './hosted-review-git-options'
import { stackedReviewFailure } from '../../shared/source-control/hosted-review/stacked-hosted-review-failure-copy'

/** Stacked pull requests were GitHub-only; the GitHub forge is removed. */
export async function createStackedHostedReview(
  _repoPath: string,
  _input: CreateStackedHostedReviewInput,
  _executionHostId: ExecutionHostId,
  _options: HostedReviewExecutionOptions = {}
): Promise<CreateStackedHostedReviewResult> {
  return stackedReviewFailure('stack_github_only')
}
