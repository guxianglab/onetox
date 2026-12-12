import { useCallback, useMemo } from 'react'
import { useAppStore } from '@/store'
import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import { getWorkItemRepo } from '@/lib/work-items/work-item-repo-row'
import { getTaskPageRepoSourceContext } from '../../lib/work-items/task-repo-source-context'
import type { TaskPageProviderStateModel } from './use-task-page-provider-state'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'
export function useTaskPageDetailRouting(model: TaskPageProviderStateModel) {
  const { pageData, openTaskPage, repos, selectedRepos, primaryRepo, gitlabDialogItem } = model
  const openGitLabDetailPage = useCallback(
    (item: GitLabWorkItem) => {
      openTaskPage(
        {
          taskSource: 'gitlab',
          preselectedRepoId: item.repoId,
          openGitLabWorkItem: item,
          openGitLabSourceContext: getTaskPageRepoSourceContext(
            getWorkItemRepo(repos, item),
            'gitlab',
            item.projectRef
          )
        },
        {
          recordTasksInteraction: false
        }
      )
    },
    [openTaskPage, repos]
  )
  const closeGitLabDialog = useCallback(() => {
    const state = useAppStore.getState()
    const currentEntry = state.worktreeNavHistory[state.worktreeNavHistoryIndex]
    if (
      typeof currentEntry === 'object' &&
      currentEntry.kind === 'task-detail' &&
      state.worktreeNavHistoryIndex > 0
    ) {
      state.goBackWorktree()
      return
    }
    useAppStore.setState((s) => ({
      taskPageData: {
        ...s.taskPageData,
        openGitLabWorkItem: undefined,
        openGitLabSourceContext: undefined
      }
    }))
  }, [])
  const gitlabDialogRepo = useMemo(
    () =>
      gitlabDialogItem ? (getWorkItemRepo(selectedRepos, gitlabDialogItem) ?? primaryRepo) : null,
    [gitlabDialogItem, primaryRepo, selectedRepos]
  )
  const gitlabDialogSourceContext = useMemo<TaskSourceContext | null>(() => {
    if (!gitlabDialogItem) {
      return null
    }
    if (
      pageData.openGitLabSourceContext?.provider === 'gitlab' &&
      pageData.openGitLabWorkItem?.id === gitlabDialogItem.id &&
      pageData.openGitLabWorkItem.repoId === gitlabDialogItem.repoId &&
      pageData.openGitLabWorkItem.repoHostId === gitlabDialogItem.repoHostId
    ) {
      return pageData.openGitLabSourceContext
    }
    return gitlabDialogRepo
      ? getTaskPageRepoSourceContext(gitlabDialogRepo, 'gitlab', gitlabDialogItem.projectRef)
      : null
  }, [
    gitlabDialogItem,
    gitlabDialogRepo,
    pageData.openGitLabSourceContext,
    pageData.openGitLabWorkItem
  ])
  return Object.assign(model, {
    openGitLabDetailPage,
    closeGitLabDialog,
    gitlabDialogRepo,
    gitlabDialogSourceContext
  })
}
export type TaskPageDetailRoutingModel = ReturnType<typeof useTaskPageDetailRouting>
