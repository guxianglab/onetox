import { useState } from 'react'
import type { GitLabWorkItem } from '../../../../../shared/gitlab/gitlab-types'
import type { BaseRefSearchResult } from '../../../../../shared/repository/repo-types'
import type { SmartNameMode } from '../../../../../shared/new-workspace/smart-workspace-source-results'
import type { MrStateFilter } from './smart-workspace-localized-options'

export function useWorkItemSourceState(textOnly: boolean, value: string) {
  const [mode, setMode] = useState<SmartNameMode>(textOnly ? 'text' : 'smart')
  const [mrStateFilter, setMrStateFilter] = useState<MrStateFilter>('opened')
  const [debouncedQuery, setDebouncedQuery] = useState(value)
  const [gitlabItems, setGitlabItems] = useState<GitLabWorkItem[]>([])
  const [branches, setBranches] = useState<BaseRefSearchResult[]>([])
  const [branchResultsSource, setBranchResultsSource] = useState<{
    repoId: string
    query: string
  } | null>(null)
  const [gitlabLoading, setGitlabLoading] = useState(false)
  const [branchesLoading, setBranchesLoading] = useState(false)
  const [commandValue, setCommandValue] = useState('')

  return {
    mode,
    setMode,
    mrStateFilter,
    setMrStateFilter,
    debouncedQuery,
    setDebouncedQuery,
    gitlabItems,
    setGitlabItems,
    branches,
    setBranches,
    branchResultsSource,
    setBranchResultsSource,
    gitlabLoading,
    setGitlabLoading,
    branchesLoading,
    setBranchesLoading,
    commandValue,
    setCommandValue
  }
}
