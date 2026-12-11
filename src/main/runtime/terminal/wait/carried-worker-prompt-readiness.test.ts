import { describe, expect, it, vi } from 'vitest'
import { OrcaRuntimeService } from '../../orca-runtime'
import { waitForCarriedWorkerReady } from './carried-worker-prompt-readiness'

describe('waitForCarriedWorkerReady', () => {
  it('honors an already-aborted signal before returning a stored brief fetch', async () => {
    const runtime = new OrcaRuntimeService(null)
    const onBriefWon = vi.fn()
    const controller = new AbortController()
    controller.abort()

    await expect(
      waitForCarriedWorkerReady(
        runtime,
        'term_worker',
        {
          agent: 'opencode',
          hasFetchedBrief: () => true,
          onBriefFetched: () => () => undefined,
          onBriefWon
        },
        10_000,
        controller.signal
      )
    ).rejects.toThrow('request_aborted')
    expect(onBriefWon).not.toHaveBeenCalled()
  })
})
