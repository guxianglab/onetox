import type { GitHubRepositoryIdentity } from '../../../../shared/source-control/hosted-review/repository-identity'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'
import {
  type CreateHostedReviewInput,
  type CreateHostedReviewResult,
  type CreateStackedHostedReviewInput,
  type CreateStackedHostedReviewResult,
  type HostedReviewCreationEligibility,
  type HostedReviewCreationEligibilityArgs,
  type HostedReviewForBranchReply,
  type HostedReviewProvider,
  hostedReviewForBranchReply
} from '../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { GitAdmissionTier } from '../../../../shared/rpc-contract/source-control/git-admission-tier-params'

import { detectHostedReviewProvider } from '../../../source-control/forge-provider-detection'
import { readHostedReviewForBranch } from '../../../source-control/hosted-review'
import { getStoredRepoExecutionHostId } from '../../../workspaces/execution-host/repo-execution-host'
import { hostedReviewSshConnectionId } from '../../../source-control/hosted-review-execution-host'
import {
  createHostedReview,
  getHostedReviewCreationEligibility
} from '../../../source-control/hosted-review-creation'
import type { HostedReviewExecutionOptions } from '../../../source-control/hosted-review-git-options'
import { createStackedHostedReview } from '../../../source-control/stacked-hosted-review-creation'
import { getProjectSlug } from '../../../gitlab/merge-requests/merge-request-lookup'
import { getGiteaRepoSlug } from '../../../gitea/client'

type HostedReviewTargetArgs = { repoSelector: string; worktreeSelector?: string }

type RuntimeHostedReviewCommandsDeps = {
  resolveRepo: (selector: string) => Promise<Repo>
  resolveTarget: (args: HostedReviewTargetArgs) => Promise<{ repo: Repo; repoPath: string }>
  getExecutionOptions: (
    repo: Repo,
    admissionTier?: GitAdmissionTier
  ) => HostedReviewExecutionOptions | undefined
  recordCreated: (repoId: string, number: number, url: string) => void
}

/** Forge-agnostic slug identity. The GitHub fork-parent probe went with the github trim,
 *  so retained forges report no upstream; undefined keeps "unavailable" semantics. */
export type RepoUpstreamProbe = {
  upstream: GitHubRepositoryIdentity | null | undefined
  origin: GitHubRepositoryIdentity | null
}

/** Resolve the repo's slug through the retained forge providers (GitLab, Gitea). */
async function resolveForgeRepoSlug(
  repoPath: string,
  executionHostId: ExecutionHostId,
  options: HostedReviewExecutionOptions | undefined
): Promise<GitHubRepositoryIdentity | null> {
  const provider = await detectHostedReviewProvider({
    repoPath,
    executionHostId,
    ...options
  })
  const connectionId = hostedReviewSshConnectionId(executionHostId)
  if (provider === 'gitlab') {
    const ref = await getProjectSlug(repoPath, connectionId, options)
    if (!ref) {
      return null
    }
    const segments = ref.path.split('/').filter((segment) => segment.length > 0)
    const repo = segments.at(-1)
    if (repo === undefined || segments.length < 2) {
      return null
    }
    return { host: ref.host, owner: segments.slice(0, -1).join('/'), repo }
  }
  if (provider === 'gitea') {
    const ref = await getGiteaRepoSlug(repoPath, connectionId, options)
    if (!ref) {
      return null
    }
    return { host: ref.host, owner: ref.owner, repo: ref.repo }
  }
  return null
}

export class RuntimeHostedReviewCommands {
  constructor(private readonly deps: RuntimeHostedReviewCommandsDeps) {}

  async getRepoSlug(repoSelector: string): Promise<GitHubRepositoryIdentity | null> {
    const repo = await this.deps.resolveRepo(repoSelector)
    return resolveForgeRepoSlug(
      repo.path,
      getStoredRepoExecutionHostId(repo),
      this.deps.getExecutionOptions(repo)
    )
  }

  async getRepoUpstream(repoSelector: string): Promise<RepoUpstreamProbe> {
    const origin = await this.getRepoSlug(repoSelector)
    return { upstream: null, origin }
  }

  async detectHostedReviewProvider(repoSelector: string): Promise<HostedReviewProvider> {
    const repo = await this.deps.resolveRepo(repoSelector)
    const executionOptions = this.deps.getExecutionOptions(repo)
    return detectHostedReviewProvider({
      repoPath: repo.path,
      executionHostId: getStoredRepoExecutionHostId(repo),
      ...executionOptions
    })
  }

  async getHostedReviewForBranch(args: {
    repoSelector: string
    branch: string
    admissionTier?: GitAdmissionTier
    currentHeadOid?: string | null
    active?: boolean
    force?: boolean
    userRefresh?: boolean
    reportReadOutcome?: boolean
    linkedGitHubPR?: number | null
    fallbackGitHubPR?: number | null
    linkedGitLabMR?: number | null
    linkedBitbucketPR?: number | null
    linkedAzureDevOpsPR?: number | null
    linkedGiteaPR?: number | null
  }): Promise<HostedReviewForBranchReply> {
    const repo = await this.deps.resolveRepo(args.repoSelector)
    const executionOptions = this.deps.getExecutionOptions(repo, args.admissionTier ?? 'background')
    const read = await readHostedReviewForBranch({
      repoPath: repo.path,
      executionHostId: getStoredRepoExecutionHostId(repo),
      branch: args.branch,
      currentHeadOid: args.currentHeadOid ?? null,
      ...(args.active === true ? { active: true } : {}),
      ...(args.force === true ? { force: true } : {}),
      ...(args.userRefresh === true ? { userRefresh: true } : {}),
      linkedGitHubPR: args.linkedGitHubPR ?? null,
      fallbackGitHubPR: args.linkedGitHubPR == null ? (args.fallbackGitHubPR ?? null) : null,
      linkedGitLabMR: args.linkedGitLabMR ?? null,
      linkedBitbucketPR: args.linkedBitbucketPR ?? null,
      linkedAzureDevOpsPR: args.linkedAzureDevOpsPR ?? null,
      linkedGiteaPR: args.linkedGiteaPR ?? null,
      ...executionOptions
    })
    return hostedReviewForBranchReply(read, args.reportReadOutcome)
  }

  async getHostedReviewCreationEligibility(
    args: Omit<HostedReviewCreationEligibilityArgs, 'repoPath'> & HostedReviewTargetArgs
  ): Promise<HostedReviewCreationEligibility> {
    const { repo, repoPath } = await this.deps.resolveTarget(args)
    const executionOptions = this.deps.getExecutionOptions(repo, 'interactive')
    return getHostedReviewCreationEligibility({
      repoPath,
      executionHostId: getStoredRepoExecutionHostId(repo),
      branch: args.branch,
      base: args.base ?? null,
      hasUncommittedChanges: args.hasUncommittedChanges,
      hasUpstream: args.hasUpstream,
      ahead: args.ahead,
      behind: args.behind,
      linkedGitHubPR: args.linkedGitHubPR ?? null,
      fallbackGitHubPR: args.linkedGitHubPR == null ? (args.fallbackGitHubPR ?? null) : null,
      linkedGitLabMR: args.linkedGitLabMR ?? null,
      linkedBitbucketPR: args.linkedBitbucketPR ?? null,
      linkedAzureDevOpsPR: args.linkedAzureDevOpsPR ?? null,
      linkedGiteaPR: args.linkedGiteaPR ?? null,
      currentHeadOid: args.currentHeadOid ?? null,
      ...executionOptions
    })
  }

  async createHostedReview(
    args: CreateHostedReviewInput & HostedReviewTargetArgs
  ): Promise<CreateHostedReviewResult> {
    const { repo, repoPath } = await this.deps.resolveTarget(args)
    const executionOptions = this.deps.getExecutionOptions(repo, 'interactive')
    const input = {
      provider: args.provider,
      base: args.base,
      head: args.head,
      title: args.title,
      body: args.body,
      draft: args.draft,
      ...(args.useTemplate !== undefined ? { useTemplate: args.useTemplate } : {})
    }
    const executionHostId = getStoredRepoExecutionHostId(repo)
    const result = executionOptions
      ? await createHostedReview(repoPath, input, executionHostId, executionOptions)
      : await createHostedReview(repoPath, input, executionHostId)
    if (result.ok) {
      this.deps.recordCreated(repo.id, result.number, result.url)
    }
    return result
  }

  async createStackedHostedReview(
    args: CreateStackedHostedReviewInput & HostedReviewTargetArgs
  ): Promise<CreateStackedHostedReviewResult> {
    const { repo, repoPath } = await this.deps.resolveTarget(args)
    const executionOptions = this.deps.getExecutionOptions(repo, 'interactive')
    const result = await createStackedHostedReview(
      repoPath,
      {
        provider: args.provider,
        base: args.base,
        head: args.head,
        title: args.title,
        body: args.body,
        draft: args.draft,
        ...(args.useTemplate !== undefined ? { useTemplate: args.useTemplate } : {})
      },
      getStoredRepoExecutionHostId(repo),
      executionOptions ?? {}
    )
    if (result.ok) {
      this.deps.recordCreated(repo.id, result.number, result.url)
    }
    return result
  }
}
