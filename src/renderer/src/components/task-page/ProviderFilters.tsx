import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import { TaskPageGitLabFilters } from './gitlab/Filters'
export function TaskPageProviderFilters({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element | null {
  // GitLab work items are the only task source; its filters row also renders the page header.
  return <TaskPageGitLabFilters model={model} />
}
