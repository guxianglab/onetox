import type { TaskPageGlobalEffectsModel } from './use-task-page-global-effects'
import { shouldHideTaskPageListChrome } from './task-page-list-chrome-visibility'
export function useTaskPageComposerActions(model: TaskPageGlobalEffectsModel) {
  const { taskSource, gitlabDialogItem } = model
  const taskPageListChromeHidden = shouldHideTaskPageListChrome({
    taskSource,
    hasGitLabDetail: Boolean(gitlabDialogItem)
  })
  const nextModel = model as typeof model & {
    taskPageListChromeHidden: typeof taskPageListChromeHidden
  }
  nextModel.taskPageListChromeHidden = taskPageListChromeHidden
  return nextModel
}
export type TaskPageComposerActionsModel = ReturnType<typeof useTaskPageComposerActions>
