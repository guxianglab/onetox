import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import {
  getTaskSourceCacheScope,
  type TaskSourceContext
} from '../../../../shared/work-items/task-source-context'
import { parseCmdJTaskSourceUrl } from '@/lib/workspace/search/worktrees/worktree-palette-task-url-match'
import { isWorktreePaletteQueryTooLarge } from '../../../../shared/palette-match/worktree-palette-query-bounds'

export type CmdJTask = { provider: 'gitlab'; issue: GitLabWorkItem }

export type CmdJTaskSearchResult = {
  id: string
  task: CmdJTask
  title: string
  identifier: string
  status: string
  sourceContext: TaskSourceContext
  initialRepoId: string | null
  hostLabel: string
}

export function isCmdJTaskSearchQuery(query: string): boolean {
  const text = query.trim()
  return (
    text.length >= 2 &&
    !isWorktreePaletteQueryTooLarge(text) &&
    !/^\w+:\/\//.test(text) &&
    !parseCmdJTaskSourceUrl(text)
  )
}

export function makeCmdJTaskSearchResult(
  task: CmdJTask,
  sourceContext: TaskSourceContext,
  initialRepoId: string | null,
  hostLabel: string
): CmdJTaskSearchResult {
  return {
    id: `task:${getTaskSourceCacheScope(sourceContext)}:${task.issue.url}`,
    task,
    title: task.issue.title,
    identifier: `#${task.issue.number}`,
    status: task.issue.state,
    sourceContext,
    initialRepoId,
    hostLabel
  }
}

export function mergeCmdJTaskSearchResults(
  groups: readonly (readonly CmdJTaskSearchResult[])[]
): CmdJTaskSearchResult[] {
  const results = new Map<string, CmdJTaskSearchResult>()
  for (const group of groups) {
    for (const result of group) {
      results.set(result.id, result)
    }
  }
  return [...results.values()]
    .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    .slice(0, 30)
}
