import type { TaskPageStoreBindingsModel } from './use-task-page-store-bindings'
import { useMemo, useState, useRef, useEffect } from 'react'
import {
  getTaskEligibleRepos,
  normalizeTaskRepoSelection,
  getInitialTaskRepoSelection,
  getTaskProjectPickerGroups
} from '../../../../shared/work-items/task-repo-selection'
import { areStringSetsEqual } from '@/components/task-page/task-page-string-set-equality'
import { buildSelectedReposKey } from '@/components/task-page/task-page-work-item-pagination'
import type { TaskProvider } from '../../../../shared/work-items/task-providers'
import {
  getGitLabIssueFilters,
  getGitLabMRFilters,
  getSourceOptions
} from '@/components/task-page/task-page-localized-options'
import { getTaskPageRepoSourceContext } from '../../lib/work-items/task-repo-source-context'

// GitHub, Linear and Jira sources are removed; GitLab work items are the only task list left.
const visibleTaskProviders: TaskProvider[] = ['gitlab']

export function useTaskPageRepoSelection(model: TaskPageStoreBindingsModel) {
  const { settings, pageData, repos } = model
  const eligibleRepos = useMemo(() => getTaskEligibleRepos(repos), [repos])

  const resolvedInitialSelection = useMemo<ReadonlySet<string>>(
    () =>
      getInitialTaskRepoSelection(
        eligibleRepos,
        pageData.preselectedRepoId,
        settings?.defaultRepoSelection
      ),
    [eligibleRepos, pageData.preselectedRepoId, settings?.defaultRepoSelection]
  )
  const [repoSelection, setRepoSelection] = useState<ReadonlySet<string>>(resolvedInitialSelection)
  const taskPickerGroups = useMemo(
    () => getTaskProjectPickerGroups(eligibleRepos, repoSelection),
    [eligibleRepos, repoSelection]
  )
  const taskPickerRepos = useMemo(
    () => taskPickerGroups.map((group) => group.repo),
    [taskPickerGroups]
  )

  // Prune removed repos while preserving sticky-all and unchanged Set identity to avoid fetch churn.
  const prevTaskPickerCountRef = useRef(taskPickerRepos.length)
  useEffect(() => {
    const prevCount = prevTaskPickerCountRef.current
    prevTaskPickerCountRef.current = taskPickerRepos.length
    const eligibleIds = new Set(eligibleRepos.map((r) => r.id))
    const wasAll = repoSelection.size === prevCount && prevCount > 0
    const pruned = new Set<string>()
    for (const id of repoSelection) {
      if (eligibleIds.has(id)) {
        pruned.add(id)
      }
    }
    if (wasAll) {
      const allNow = new Set(taskPickerRepos.map((repo) => repo.id))
      if (!areStringSetsEqual(allNow, repoSelection)) {
        setRepoSelection(allNow)
      }
      return
    }
    if (pruned.size === 0 && eligibleIds.size === 0) {
      return
    }
    const normalized = normalizeTaskRepoSelection(eligibleRepos, pruned)
    if (!areStringSetsEqual(normalized, repoSelection)) {
      setRepoSelection(normalized)
    }
  }, [eligibleRepos, repoSelection, taskPickerRepos])
  const selectedRepos = useMemo(
    () => eligibleRepos.filter((r) => repoSelection.has(r.id)),
    [eligibleRepos, repoSelection]
  )

  // Key by each repo's GitLab source context so twins on different hosts never share a query key.
  const selectedReposKey = useMemo(
    () => buildSelectedReposKey(selectedRepos, (r) => getTaskPageRepoSourceContext(r, 'gitlab')),
    [selectedRepos]
  )

  const primaryRepo = selectedRepos[0] ?? null
  const defaultTaskSource = settings?.defaultTaskSource ?? 'gitlab'
  const sourceOptions = getSourceOptions()
  const gitLabIssueFilters = getGitLabIssueFilters()
  const gitLabMRFilters = getGitLabMRFilters()
  const visibleSourceOptions = useMemo(
    () => sourceOptions.filter((source) => source.id === 'gitlab'),
    [sourceOptions]
  )

  const nextModel = model as typeof model & {
    eligibleRepos: typeof eligibleRepos
    resolvedInitialSelection: typeof resolvedInitialSelection
    repoSelection: typeof repoSelection
    setRepoSelection: typeof setRepoSelection
    taskPickerGroups: typeof taskPickerGroups
    taskPickerRepos: typeof taskPickerRepos
    prevTaskPickerCountRef: typeof prevTaskPickerCountRef
    selectedRepos: typeof selectedRepos
    selectedReposKey: typeof selectedReposKey
    primaryRepo: typeof primaryRepo
    defaultTaskSource: typeof defaultTaskSource
    visibleTaskProviders: typeof visibleTaskProviders
    sourceOptions: typeof sourceOptions
    gitLabIssueFilters: typeof gitLabIssueFilters
    gitLabMRFilters: typeof gitLabMRFilters
    visibleSourceOptions: typeof visibleSourceOptions
  }
  nextModel.eligibleRepos = eligibleRepos
  nextModel.resolvedInitialSelection = resolvedInitialSelection
  nextModel.repoSelection = repoSelection
  nextModel.setRepoSelection = setRepoSelection
  nextModel.taskPickerGroups = taskPickerGroups
  nextModel.taskPickerRepos = taskPickerRepos
  nextModel.prevTaskPickerCountRef = prevTaskPickerCountRef
  nextModel.selectedRepos = selectedRepos
  nextModel.selectedReposKey = selectedReposKey
  nextModel.primaryRepo = primaryRepo
  nextModel.defaultTaskSource = defaultTaskSource
  nextModel.visibleTaskProviders = visibleTaskProviders
  nextModel.sourceOptions = sourceOptions
  nextModel.gitLabIssueFilters = gitLabIssueFilters
  nextModel.gitLabMRFilters = gitLabMRFilters
  nextModel.visibleSourceOptions = visibleSourceOptions
  return nextModel
}
export type TaskPageRepoSelectionModel = ReturnType<typeof useTaskPageRepoSelection>
