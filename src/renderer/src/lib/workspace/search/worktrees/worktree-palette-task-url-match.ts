import type { HostedReviewInfo } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { parseGitLabIssueOrMRLink } from '../../../../../../shared/new-workspace/gitlab-links'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import {
  worktreeMatchesGitLabUrl,
  type GitLabIssueOrMRLink
} from './worktree-palette-gitlab-url-match'
import { isWorktreePaletteQueryTooLarge } from '../../../../../../shared/palette-match/worktree-palette-query-bounds'
import { buildWorktreePaletteTaskUrlResult } from './worktree-palette-task-url-result'
import type { PaletteSearchResult } from './worktree-palette-search'
import { getPaletteWorktreeExecutionHostId } from '../palette-repo-resolution'

export type CmdJTaskSourceUrl = { provider: 'gitlab'; link: GitLabIssueOrMRLink }

export type CmdJTaskUrlCreatePreview = {
  provider: 'gitlab'
  identifier: string
  subtitle: string
  createLabel: string
  kindLabel: string
  loading?: boolean
}

export function parseCmdJTaskSourceUrl(query: string): CmdJTaskSourceUrl | null {
  const trimmed = query.trim()
  if (!trimmed || isWorktreePaletteQueryTooLarge(trimmed)) {
    return null
  }

  const gitlab = parseGitLabIssueOrMRLink(trimmed)
  if (gitlab) {
    return { provider: 'gitlab', link: gitlab }
  }

  return null
}

export function getCmdJTaskUrlCreatePreview(
  intent: CmdJTaskSourceUrl
): CmdJTaskUrlCreatePreview | null {
  const { slug, number, type } = intent.link
  const project = `${slug.host}/${slug.path}`
  const kindLabel = type === 'mr' ? 'GitLab merge request' : 'GitLab issue'
  const identifier = type === 'mr' ? `!${number}` : `#${number}`
  return {
    provider: 'gitlab',
    identifier,
    subtitle: project,
    kindLabel,
    createLabel: `Create worktree from ${kindLabel} ${project}${identifier}`
  }
}

export function matchWorktreePaletteTaskUrl(args: {
  worktree: Worktree
  intent: CmdJTaskSourceUrl
  repo?: Repo
  review?: HostedReviewInfo | null
}): PaletteSearchResult | null {
  const { worktree, intent, repo, review } = args
  const worktreeHostId = getPaletteWorktreeExecutionHostId(worktree)
  if (!worktreeMatchesGitLabUrl(worktree, intent.link, repo, review)) {
    return null
  }
  return buildWorktreePaletteTaskUrlResult({
    worktreeId: worktree.id,
    ...(worktreeHostId ? { worktreeHostId } : {}),
    labelKind: intent.link.type === 'mr' ? 'mr' : 'issue',
    text: `${intent.link.type === 'mr' ? 'MR' : 'Issue'} #${intent.link.number}`
  })
}
