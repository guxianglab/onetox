import type { HostedReviewLocalGitOptions } from './hosted-review-git-options'

export type ReviewPushRepoArgs = {
  repoPath: string
  branchName: string
  connectionId?: string | null
  localGitOptions: HostedReviewLocalGitOptions
}

export function normalizedRepoFullName(
  repo: { full_name?: string | null } | null | undefined
): string | null {
  return repo?.full_name?.trim().toLowerCase() || null
}

/** Lowercased owner/repo names the branch pushes to; the GitHub upstream tracker is gone, so unknown. */
export async function readReviewPushRepoNames(
  _args: ReviewPushRepoArgs,
  _toFullName: (url: string) => string | null
): Promise<readonly string[] | null> {
  return null
}
