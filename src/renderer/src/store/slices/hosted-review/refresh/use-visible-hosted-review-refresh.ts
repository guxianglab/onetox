import { useEffect } from 'react'
import { onRuntimeEnvironmentRevisionsChanged } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { useAppStore } from '@/store/index'
import { isWindowVisible } from '@/lib/window-activity/window-visibility-interval'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { createVisibleHostedReviewRefreshScheduler } from '@/store/slices/hosted-review/refresh/visible-hosted-review-refresh-scheduler'
import { followOwningHostCadence } from '@/store/slices/hosted-review/refresh/owning-host-cadence-replan'
import { createWorkspaceReferenceRefreshTargetsSelector } from '@/components/sidebar/workspace-card/review/workspace-reference-refresh-targets'

export function useVisibleHostedReviewRefresh({ enabled }: { enabled: boolean }): void {
  useEffect(() => {
    if (!enabled) {
      return
    }
    const scheduler = createVisibleHostedReviewRefreshScheduler()
    const selectReferences = createWorkspaceReferenceRefreshTargetsSelector({
      selectedOnly: isWebClientLocation()
    })
    let referenceTargets: readonly ReturnType<typeof selectReferences>[number][] = []
    let referenceInputs = referenceTargets
    const { update: applyTargets, dispose: stopFollowingCadence } = followOwningHostCadence(
      () => [...referenceTargets],
      (targets) => {
        referenceTargets = targets
      }
    )
    const update = (reviewInputsChanged: boolean): void => {
      if (!isWindowVisible()) {
        return
      }
      const state = useAppStore.getState()
      const references = selectReferences(state, reviewInputsChanged)
      if (!reviewInputsChanged && references === referenceInputs) {
        return
      }
      referenceInputs = references
      referenceTargets = references
      applyTargets()
    }
    const visibilityChanged = (): void => {
      scheduler.setVisible(false)
      update(true)
      scheduler.setVisible(isWindowVisible())
    }
    const unsubscribe = useAppStore.subscribe((state, previous) => {
      update(
        state.repos !== previous.repos ||
          state.worktreesByRepo !== previous.worktreesByRepo ||
          state.detectedWorktreesByRepo !== previous.detectedWorktreesByRepo ||
          state.folderWorkspaces !== previous.folderWorkspaces ||
          state.projectGroups !== previous.projectGroups
      )
    })
    const stopRevisionChanges = onRuntimeEnvironmentRevisionsChanged(() => update(true))
    visibilityChanged()
    document.addEventListener('visibilitychange', visibilityChanged)
    return () => {
      unsubscribe()
      stopRevisionChanges()
      stopFollowingCadence()
      document.removeEventListener('visibilitychange', visibilityChanged)
      scheduler.dispose()
    }
  }, [enabled])
}
