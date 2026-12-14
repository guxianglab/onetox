import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { buildGitLabWorkspaceSource } from '../../../../../shared/new-workspace/workspace-source'
import { parseGitLabIssueOrMRLink } from '../../../../../shared/new-workspace/gitlab-links'
import type { RowEntry } from '../name-field/smart-workspace-name-field-model'

export type WorkItemSourceContexts = {
  gitlab: TaskSourceContext | null
}
export function resolveWorkItemSourceRow(
  row: RowEntry,
  contexts: WorkItemSourceContexts
):
  | (ReturnType<typeof buildGitLabWorkspaceSource> & {
      taskSourceContext?: TaskSourceContext
    })
  | null {
  if (row.kind !== 'gitlab') {
    return null
  }
  const { type, number, title, url, repoId } = row.item
  const gitlab = parseGitLabIssueOrMRLink(url)
  const identity = gitlab
    ? { provider: 'gitlab' as const, webUrl: `${new URL(url).origin}/${gitlab.slug.path}` }
    : contexts.gitlab?.providerIdentity
  return {
    provider: 'gitlab',
    type,
    number,
    title,
    url,
    repoId,
    taskSourceContext: contexts.gitlab
      ? { ...contexts.gitlab, providerIdentity: identity }
      : undefined
  }
}
