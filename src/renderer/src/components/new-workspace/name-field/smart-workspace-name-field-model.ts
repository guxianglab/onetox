import type React from 'react'
import type { useAppStore } from '@/store'
import type { GitLabWorkItem } from '../../../../../shared/gitlab/gitlab-types'
import type { BaseRefSearchResult } from '../../../../../shared/repository/repo-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type {
  SmartNameMode,
  SmartWorkspaceSourceRow
} from '../../../../../shared/new-workspace/smart-workspace-source-results'

export type RepoOption = ReturnType<typeof useAppStore.getState>['repos'][number]

export type SmartWorkspaceNameFieldProps = {
  repos: readonly RepoOption[]
  selectedRepo?: RepoOption | null
  repoId: string
  onRepoChange: (repoId: string) => void
  value: string
  onValueChange: (value: string) => void
  /** Optional; when omitted, GitLab paste-URL detection is silently skipped. */
  onGitLabItemSelect?: (item: GitLabWorkItem) => void
  onBranchSelect: (refName: string, localBranchName: string) => void
  selectedSource: SmartWorkspaceNameSelection | null
  onClearSelectedSource: () => void
  gitlabSourceContext?: TaskSourceContext | null
  inputRef?: React.RefObject<HTMLInputElement | null>
  onPlainEnter?: () => void
  disabled?: boolean
  disabledPlaceholder?: string
  textOnly?: boolean
  branchesEnabled?: boolean
  repoBackedSourcesDisabled?: boolean
  repoBackedSearchRepos?: readonly RepoOption[]
  allowCrossRepoProjectAdd?: boolean
  crossRepoSwitchTarget?: 'project' | 'task-source'
  onActiveSourceModeChange?: (mode: SmartNameMode) => void
}

export type SmartWorkspaceNameSelection = {
  kind: 'github-pr' | 'github-issue' | 'gitlab-mr' | 'gitlab-issue' | 'branch' | 'linear' | 'jira'
  label: string
  url?: string
}

export type RowEntry = SmartWorkspaceSourceRow

export type RepoBackedSearchTarget = {
  repo: RepoOption
  gitlabSourceContext: TaskSourceContext | null
}

export type SmartWorkspaceNameFieldSearchState = {
  debouncedQuery: string
  gitlabItems: GitLabWorkItem[]
  branches: BaseRefSearchResult[]
  branchResultsSource: { repoId: string; query: string } | null
}

export const EMPTY_REPO_SEARCH_REPOS: readonly RepoOption[] = []
export const SEARCH_DEBOUNCE_MS = 200
export const RESULT_LIMIT = 12

export type WorkItemSourceSearchProps = Pick<
  SmartWorkspaceNameFieldProps,
  | 'repos'
  | 'selectedRepo'
  | 'repoId'
  | 'value'
  | 'disabled'
  | 'textOnly'
  | 'branchesEnabled'
  | 'repoBackedSourcesDisabled'
  | 'repoBackedSearchRepos'
  | 'crossRepoSwitchTarget'
  | 'gitlabSourceContext'
> & {
  sourceSelected?: boolean
  gitlabEnabled?: boolean
  typedTextEnabled?: boolean
}
export type NormalizedWorkItemSourceSearchProps = WorkItemSourceSearchProps & {
  disabled: boolean
  textOnly: boolean
  branchesEnabled: boolean
  repoBackedSourcesDisabled: boolean
  repoBackedSearchRepos: readonly RepoOption[]
  crossRepoSwitchTarget: 'project' | 'task-source'
}
