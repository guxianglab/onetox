import React from 'react'
import { useTaskPageStoreBindings } from './use-task-page-store-bindings'
import { useTaskPageRepoSelection } from './use-task-page-repo-selection'
import { useTaskPageRuntimeHosts } from './use-task-page-runtime-hosts'
import { useTaskPageSourceAvailability } from './use-task-page-source-availability'
import { useTaskPageProviderState } from './use-task-page-provider-state'
import { useTaskPageDetailRouting } from './use-task-page-detail-routing'
import { useTaskPageResumeRestoration } from './use-task-page-resume-restoration'
import { useTaskPageGitLabLoading } from './gitlab/use-task-page-gitlab-loading'
import { useTaskPageWorkspaceActions } from './use-task-page-workspace-actions'
import { useTaskPageGlobalEffects } from './use-task-page-global-effects'
import { useTaskPageComposerActions } from './use-task-page-composer-actions'
import { TaskPageSurface } from './Surface'

export default function TaskPage(): React.JSX.Element {
  const stage1 = useTaskPageStoreBindings()
  const stage2 = useTaskPageRepoSelection(stage1)
  const stage3 = useTaskPageRuntimeHosts(stage2)
  const stage4 = useTaskPageSourceAvailability(stage3)
  const stage5 = useTaskPageProviderState(stage4)
  const stage6 = useTaskPageDetailRouting(stage5)
  const stage7 = useTaskPageResumeRestoration(stage6)
  const stage8 = useTaskPageGitLabLoading(stage7)
  const stage9 = useTaskPageWorkspaceActions(stage8)
  const stage10 = useTaskPageGlobalEffects(stage9)
  const stage11 = useTaskPageComposerActions(stage10)
  return <TaskPageSurface model={stage11} />
}
