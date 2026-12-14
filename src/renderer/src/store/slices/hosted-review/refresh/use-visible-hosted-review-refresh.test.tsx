// Mounting the visible hosted-review refresh must create the scheduler, drive it from the
// store's visible GitLab/Gitea reviews, and dispose it on unmount (review acceptance).
// @vitest-environment happy-dom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { schedulers } = vi.hoisted(() => {
  const schedulers: {
    update: ReturnType<typeof vi.fn>
    setVisible: ReturnType<typeof vi.fn>
    dispose: ReturnType<typeof vi.fn>
  }[] = []
  return { schedulers }
})

vi.mock('@/store/slices/hosted-review/refresh/visible-hosted-review-refresh-scheduler', () => ({
  createVisibleHostedReviewRefreshScheduler: () => {
    const scheduler = {
      update: vi.fn(),
      setVisible: vi.fn(),
      dispose: vi.fn()
    }
    schedulers.push(scheduler)
    return scheduler
  }
}))
vi.mock('@/runtime/rpc/environment-revisions/runtime-environment-revision', () => ({
  onRuntimeEnvironmentRevisionsChanged: () => () => undefined,
  onRuntimeEnvironmentsRetired: () => () => undefined
}))
vi.mock('@/lib/window-activity/window-visibility-interval', () => ({
  isWindowVisible: () => true
}))
vi.mock('@/app-shell/platform/web-client-location', () => ({
  isWebClientLocation: () => false
}))
vi.mock('@/components/sidebar/workspace-card/review/workspace-reference-refresh-targets', () => ({
  createWorkspaceReferenceRefreshTargetsSelector: () => () => []
}))

import { useVisibleHostedReviewRefresh } from './use-visible-hosted-review-refresh'

describe('useVisibleHostedReviewRefresh', () => {
  beforeEach(() => {
    schedulers.length = 0
  })
  afterEach(cleanup)

  it('mounts one scheduler that tracks visible review targets, disposing it on unmount', () => {
    const { unmount } = renderHook(() => useVisibleHostedReviewRefresh({ enabled: true }))
    expect(schedulers).toHaveLength(1)
    expect(schedulers[0].update).toHaveBeenCalled()
    expect(schedulers[0].setVisible).toHaveBeenLastCalledWith(true)
    unmount()
    expect(schedulers[0].dispose).toHaveBeenCalledTimes(1)
  })

  it('never mounts a scheduler while disabled', () => {
    renderHook(() => useVisibleHostedReviewRefresh({ enabled: false }))
    expect(schedulers).toHaveLength(0)
  })
})
