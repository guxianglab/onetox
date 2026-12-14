import type { TaskProvider } from '../../../../shared/work-items/task-providers'

export type TaskPageListChromeVisibilityState = {
  taskSource: TaskProvider
  hasGitLabDetail: boolean
}

export function shouldHideTaskPageListChrome({
  taskSource,
  hasGitLabDetail
}: TaskPageListChromeVisibilityState): boolean {
  // GitLab is the only remaining task source; its detail dialog hides the list chrome.
  return taskSource === 'gitlab' && hasGitLabDetail
}
