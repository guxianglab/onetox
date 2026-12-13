import type { GitHubPrStartPoint, GitPushTarget } from '../../../../shared/worktree/types'
import type { RuntimeGitLabWorktreeBaseArgs } from '../../integrations/gitlab/runtime-gitlab-worktree-base'
import { RuntimeRemoteFetchOperations } from '../../repositories/runtime-remote-fetch-operations'

export abstract class RuntimeWorktreeReviewBase extends RuntimeRemoteFetchOperations {
  async resolveManagedPrBase(_args: unknown): Promise<GitHubPrStartPoint | { error: string }> {
    return { error: 'GitHub pull request base resolution is not supported in this build.' }
  }

  async resolveManagedMrBase(
    args: RuntimeGitLabWorktreeBaseArgs
  ): Promise<
    { baseBranch: string; compareBaseRef?: string; pushTarget?: GitPushTarget } | { error: string }
  > {
    const { resolveRuntimeGitLabWorktreeBase } =
      await import('../../integrations/gitlab/runtime-gitlab-worktree-base')
    return resolveRuntimeGitLabWorktreeBase(args, {
      store: this.store ? this.requireStore() : null,
      resolveRepo: (selector) => this.resolveRepoSelector(selector)
    })
  }
}
