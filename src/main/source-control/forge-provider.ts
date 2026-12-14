import type { ExecutionHostId } from '../../shared/execution-host/execution-host'
import type {
  CreateHostedReviewInput,
  CreateHostedReviewResult,
  HostedReviewInfo,
  HostedReviewProvider
} from '../../shared/source-control/hosted-review/hosted-review-contracts'
import { mapGiteaReview, mapGitLabReview } from './forge-review-mappers'
import { hostedReviewSshConnectionId } from './hosted-review-execution-host'
import {
  hasHostedReviewLocalGitOptions,
  getHostedReviewLocalGitOptions,
  type HostedReviewExecutionOptions
} from './hosted-review-git-options'

export type ForgeProviderId = Exclude<HostedReviewProvider, 'unsupported'>

export type ForgeProviderRepositoryContext = HostedReviewExecutionOptions & {
  repoPath: string
  /** Resolved, never null: `local` and "unresolved" are no longer the same value. */
  executionHostId: ExecutionHostId
}

export type ForgeReviewForBranchInput = ForgeProviderRepositoryContext & {
  branch: string
  creationBaseBranch?: string
  linkedReviewNumber?: number | null
  fallbackReviewNumber?: number | null
  // The inspected checkout HEAD scopes implicit merged-review visibility.
  currentHeadOid?: string | null
  userRefresh?: boolean
}

export type ForgeReviewByNumberInput = ForgeProviderRepositoryContext & {
  number: number
}

export type ForgeProvider = {
  id: ForgeProviderId
  supportsReviewCreation: boolean
  resolveRepository(context: ForgeProviderRepositoryContext): Promise<unknown>
  getReviewForBranch(input: ForgeReviewForBranchInput): Promise<HostedReviewInfo | null>
  getReviewByNumber(input: ForgeReviewByNumberInput): Promise<HostedReviewInfo | null>
  createReview?(
    repoPath: string,
    input: CreateHostedReviewInput,
    executionHostId: ExecutionHostId,
    options?: HostedReviewExecutionOptions
  ): Promise<CreateHostedReviewResult>
}

/** Forge CLIs/API clients run here; only their Git reads route to SSH. */
function forgeConnectionId(context: ForgeProviderRepositoryContext): string | null {
  return hostedReviewSshConnectionId(context.executionHostId)
}

function hostedReviewExecutionArgs(
  options: HostedReviewExecutionOptions
): [] | [HostedReviewExecutionOptions] {
  return hasHostedReviewLocalGitOptions(options)
    ? [{ localGitExecOptions: getHostedReviewLocalGitOptions(options) }]
    : []
}

const gitLabForgeProvider = {
  id: 'gitlab',
  supportsReviewCreation: true,
  resolveRepository: async (context) => {
    const { getProjectSlug } = await import('../gitlab/merge-requests/merge-request-lookup')
    return getProjectSlug(
      context.repoPath,
      forgeConnectionId(context),
      ...hostedReviewExecutionArgs(context)
    )
  },
  async getReviewForBranch(input) {
    // Preserve lookup failure as unavailable so callers retain last-known review state.
    const { getMergeRequestForBranchOrThrow } =
      await import('../gitlab/merge-requests/merge-request-lookup')
    const mr = await getMergeRequestForBranchOrThrow(
      input.repoPath,
      input.branch,
      input.linkedReviewNumber ?? null,
      forgeConnectionId(input),
      { ...input, currentHeadOid: input.currentHeadOid }
    )
    return mr ? mapGitLabReview(mr) : null
  },
  async getReviewByNumber(input) {
    const { getMergeRequest } = await import('../gitlab/merge-requests/merge-request-lookup')
    const mr = await getMergeRequest(
      input.repoPath,
      input.number,
      forgeConnectionId(input),
      ...hostedReviewExecutionArgs(input)
    )
    return mr ? mapGitLabReview(mr) : null
  },
  createReview: async (...args) =>
    (await import('../gitlab/merge-requests/merge-request-creation')).createGitLabMergeRequest(
      ...args
    )
} satisfies ForgeProvider

const giteaForgeProvider = {
  id: 'gitea',
  supportsReviewCreation: true,
  resolveRepository: async (context) =>
    (await import('../gitea/client')).getGiteaRepoSlug(
      context.repoPath,
      forgeConnectionId(context),
      ...hostedReviewExecutionArgs(context)
    ),
  async getReviewForBranch(input) {
    // Lookup failure is unavailable, never proof no review exists.
    const { getGiteaPullRequestForBranchOrThrow } = await import('../gitea/client')
    const pr = await getGiteaPullRequestForBranchOrThrow(
      input.repoPath,
      input.branch,
      input.linkedReviewNumber ?? null,
      forgeConnectionId(input),
      { ...hostedReviewExecutionArgs(input)[0], creationBaseBranch: input.creationBaseBranch }
    )
    return pr ? mapGiteaReview(pr) : null
  },
  async getReviewByNumber(input) {
    const { getGiteaPullRequest } = await import('../gitea/client')
    const pr = await getGiteaPullRequest(
      input.repoPath,
      input.number,
      forgeConnectionId(input),
      ...hostedReviewExecutionArgs(input)
    )
    return pr ? mapGiteaReview(pr) : null
  },
  createReview: async (...args) =>
    (await import('../gitea/pull-request-creation')).createGiteaPullRequest(...args)
} satisfies ForgeProvider

// Preserve precedence when multiple providers can interpret a remote.
export const FORGE_PROVIDERS = [
  gitLabForgeProvider,
  giteaForgeProvider
] as const satisfies readonly ForgeProvider[]

export function getForgeProviderById(id: ForgeProviderId): ForgeProvider {
  return FORGE_PROVIDERS.find((provider) => provider.id === id) ?? gitLabForgeProvider
}
