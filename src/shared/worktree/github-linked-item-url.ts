import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../source-control/hosted-review/repository-identity'
import type { Worktree } from './types'

const GH_ITEM_PATH_RE = /^\/([^/]+)\/([^/]+)\/(issues|pull)\/(\d+)(?:\/.*)?$/i

type GitHubIssueOrPRLink = {
  slug: GitHubOwnerRepo
  number: number
  type: 'issue' | 'pr'
}

function buildGitHubRepoUrl(slug: GitHubOwnerRepo | null | undefined): string | null {
  if (!slug?.owner || !slug.repo) {
    return null
  }
  const host = slug.host ?? 'github.com'
  return `https://${host}/${encodeURIComponent(slug.owner)}/${encodeURIComponent(slug.repo)}`
}

function parseGitHubIssueOrPRLink(input: string): GitHubIssueOrPRLink | null {
  const trimmed = input.trim()
  if (!trimmed) {
    return null
  }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return null
  }
  const match = GH_ITEM_PATH_RE.exec(url.pathname.replace(/\/+$/, ''))
  if (!match) {
    return null
  }
  const number = Number.parseInt(match[4], 10)
  if (!Number.isSafeInteger(number) || number <= 0) {
    return null
  }
  return {
    slug: { owner: match[1], repo: match[2], host: url.host },
    type: match[3].toLowerCase() === 'pull' ? 'pr' : 'issue',
    number
  }
}

type GitHubLinkedItemType = 'issue' | 'pr'

export function getGitHubItemUrlRepository(
  url: string | undefined,
  type: GitHubLinkedItemType,
  itemNumber: number | null | undefined
): GitHubOwnerRepo | undefined {
  const link = url ? parseGitHubIssueOrPRLink(url) : null
  return link?.type === type && link.number === itemNumber ? link.slug : undefined
}

/** The saved URL of a linked GitHub item; its repository can differ from every git remote (fork checkouts). */
export function getWorktreeGitHubItemUrl(
  worktree: Pick<Worktree, 'linkedWorkItem' | 'linkedItems'>,
  type: GitHubLinkedItemType,
  itemNumber: number | null | undefined
): string | undefined {
  if (!itemNumber) {
    return undefined
  }
  // linkedWorkItem may select a non-GitHub task while the linked number comes from linkedItems.
  return [worktree.linkedWorkItem, ...(worktree.linkedItems ?? [])].find(
    (item) =>
      item?.provider === 'github' &&
      item.type === type &&
      item.number === itemNumber &&
      getGitHubItemUrlRepository(item.url, type, itemNumber)
  )?.url
}

/** The linked PR's saved URL reduced to its canonical form, a bounded and stable read identity. */
export function getWorktreeGitHubPRUrl(
  worktree: Pick<Worktree, 'linkedWorkItem' | 'linkedItems'>,
  prNumber: number | null | undefined
): string | undefined {
  const url = getWorktreeGitHubItemUrl(worktree, 'pr', prNumber)
  const repoUrl = buildGitHubRepoUrl(getGitHubItemUrlRepository(url, 'pr', prNumber))
  return repoUrl ? `${repoUrl}/pull/${prNumber}` : undefined
}
