import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../../shared/source-control/hosted-review/repository-identity'
import type { GitLabProjectRef } from '../../../../../../shared/gitlab/gitlab-types'

// Same shape the cache identity used before the module folded into hosted-review.
function githubRepoIdentityKey(repo: { owner: string; repo: string; host?: string }): string {
  const slug = `${repo.owner.toLowerCase()}/${repo.repo.toLowerCase()}`
  const host = repo.host?.trim().toLowerCase()
  return host && host !== 'github.com' ? `${host}/${slug}` : slug
}

function normalizedPRRepoIdentity(prRepo?: GitHubOwnerRepo | null): string {
  return prRepo ? githubRepoIdentityKey(prRepo) : 'none'
}

export function checksPanelAsyncResultKey(
  repoId: string,
  branch: string,
  prNumber: number | null,
  prRepo?: GitHubOwnerRepo | null,
  headSha?: string | null
): string {
  return `${repoId}::${branch}::${normalizedPRRepoIdentity(prRepo)}::${prNumber ?? 'none'}::${
    headSha ?? 'none'
  }`
}

export function checksPanelHostedReviewAsyncResultKey(
  repoId: string,
  branch: string,
  provider: string,
  reviewNumber: number | null,
  project?: GitLabProjectRef | null,
  headSha?: string | null
): string {
  const projectKey = project ? `${project.host}/${project.path}` : 'none'
  return `${repoId}::${branch}::${provider}::${projectKey}::${reviewNumber ?? 'none'}::${
    headSha ?? 'none'
  }`
}

export function shouldCommitChecksPanelAsyncResult(
  currentKey: string,
  requestKey: string
): boolean {
  return currentKey === requestKey
}
