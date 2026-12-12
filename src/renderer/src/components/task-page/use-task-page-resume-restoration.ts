import type { TaskPageDetailRoutingModel } from './use-task-page-detail-routing'
import { useEffect, useRef } from 'react'
import { resolveVisibleTaskProvider } from '../../../../shared/work-items/task-providers'
export function useTaskPageResumeRestoration(model: TaskPageDetailRoutingModel) {
  const {
    settings,
    persistedUIReady,
    pageData,
    resolvedInitialSelection,
    setRepoSelection,
    visibleTaskProviders,
    setTaskSource
  } = model
  const resumeAppliedRef = useRef(false)
  useEffect(() => {
    if (resumeAppliedRef.current || !persistedUIReady || !settings) {
      return
    }
    setTaskSource(
      resolveVisibleTaskProvider(
        pageData.taskSource ?? settings.defaultTaskSource,
        visibleTaskProviders
      )
    )
    setRepoSelection(resolvedInitialSelection)
    // Restore context once so later source/filter choices remain local.
    resumeAppliedRef.current = true
  }, [
    persistedUIReady,
    settings,
    pageData.taskSource,
    resolvedInitialSelection,
    visibleTaskProviders,
    setTaskSource,
    setRepoSelection
  ])
  return model
}
export type TaskPageResumeRestorationModel = ReturnType<typeof useTaskPageResumeRestoration>
