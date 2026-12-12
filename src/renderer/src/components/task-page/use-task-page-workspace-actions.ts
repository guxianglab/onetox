import type { TaskPageGitLabLoadingModel } from './gitlab/use-task-page-gitlab-loading'
import { useCallback } from 'react'
import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'
import { useAppStore } from '@/store'
import { getWorkItemRepo } from '@/lib/work-items/work-item-repo-row'
import { getGitLabWorkItemWorkspaceSeed } from './task-page-source-context'
import { getTaskPageRepoSourceContext } from '../../lib/work-items/task-repo-source-context'
type TaskPageWorkspaceActionsInput = Pick<TaskPageGitLabLoadingModel, 'repos' | 'openModal'>

export function useTaskPageWorkspaceActions<Model extends TaskPageWorkspaceActionsInput>(
  model: Model
) {
  const { repos, openModal } = model
  const openComposerForGitLabItem = useCallback(
    (item: GitLabWorkItem): void => {
      const linkedWorkItem: LinkedWorkItemSummary = {
        provider: 'gitlab',
        type: item.type,
        number: item.number,
        title: item.title,
        url: item.url,
        ...(item.repoId
          ? {
              repoId: item.repoId
            }
          : {})
      }
      openModal('new-workspace-composer', {
        linkedWorkItem,
        taskSourceContext: getTaskPageRepoSourceContext(
          getWorkItemRepo(repos, item),
          'gitlab',
          item.projectRef
        ),
        prefilledName: getGitLabWorkItemWorkspaceSeed(item),
        initialRepoId: item.repoId,
        telemetrySource: 'sidebar'
      })
    },
    [openModal, repos]
  )
  const handleUseGitLabItem = useCallback(
    (item: GitLabWorkItem): void => {
      useAppStore.getState().recordFeatureInteraction('gitlab-tasks')
      openComposerForGitLabItem(item)
    },
    [openComposerForGitLabItem]
  )
  const nextModel = model as typeof model & {
    openComposerForGitLabItem: typeof openComposerForGitLabItem
    handleUseGitLabItem: typeof handleUseGitLabItem
  }
  nextModel.openComposerForGitLabItem = openComposerForGitLabItem
  nextModel.handleUseGitLabItem = handleUseGitLabItem
  return nextModel
}
export type TaskPageWorkspaceActionsModel = ReturnType<
  typeof useTaskPageWorkspaceActions<TaskPageGitLabLoadingModel>
>
