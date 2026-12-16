import { beforeEach, expect, it, vi } from 'vitest'
import {
  WORKSPACE_CLEANUP_CACHED_SCAN_METHOD,
  WORKSPACE_CLEANUP_SCAN_STREAM_METHOD
} from './workspace-cleanup-scan-method'
import { scanWorkspaceCleanup } from '../../../../ipc/workspace-cleanup/workspace-cleanup-scan'
import { WorkspaceCleanupScanCancelledError } from '../../../../ipc/workspace-cleanup/workspace-cleanup-scan-primitives'
import {
  persistWorkspaceCleanupScanResult,
  readWorkspaceCleanupScanSnapshot
} from '../../../../workspaces/cleanup/workspace-cleanup-scan-snapshot'

vi.mock('../../../../ipc/workspace-cleanup/workspace-cleanup-scan', () => ({
  scanWorkspaceCleanup: vi.fn()
}))

vi.mock('../../../../workspaces/cleanup/workspace-cleanup-scan-snapshot', () => ({
  persistWorkspaceCleanupScanResult: vi.fn().mockResolvedValue(undefined),
  readWorkspaceCleanupScanSnapshot: vi.fn()
}))

beforeEach(() => {
  vi.clearAllMocks()
})

// Retired with the review-evidence conservative fix: the scan no longer backfills a host PR
// cache (the review data has no source in this build), so the backfill-first ordering cases
// have no seam left to pin.

it('streams progress frames, final result, and persists broad scans only', async () => {
  const order: string[] = []
  const emitted: unknown[] = []
  vi.mocked(scanWorkspaceCleanup).mockImplementation(async (_store, args, options) => {
    order.push('scan')
    options?.onProgress?.({
      scanId: args?.scanId ?? 'scan-1',
      scannedAt: 10,
      scannedWorktreeCount: 1,
      totalWorktreeCount: 1,
      candidates: [],
      errors: []
    })
    return { scannedAt: 10, candidates: [], errors: [] }
  })
  const cleanupFns = new Map<string, () => void>()
  const runtime = {
    requireStore: () => ({ getProfileStorageDirectory: () => '/profile' }),
    getExistingOrchestrationDb: () => null,
    registerOwnedSubscriptionCleanup: vi.fn((id: string, fn: () => void) => {
      cleanupFns.set(id, fn)
      return {
        releaseIfCurrent: () => {
          cleanupFns.delete(id)
          fn()
        }
      }
    })
  }
  await WORKSPACE_CLEANUP_SCAN_STREAM_METHOD.handler(
    { includeAllWorkspaces: true, scanId: 'scan-1' },
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only these runtime members.
    { runtime, connectionId: 'conn-1', requestId: 'req-1' } as unknown as Parameters<
      typeof WORKSPACE_CLEANUP_SCAN_STREAM_METHOD.handler
    >[1],
    (frame) => emitted.push(frame)
  )

  expect(order).toEqual(['scan'])
  expect(emitted).toEqual([
    {
      kind: 'progress',
      progress: {
        scanId: 'scan-1',
        scannedAt: 10,
        scannedWorktreeCount: 1,
        totalWorktreeCount: 1,
        candidates: [],
        errors: []
      }
    },
    { kind: 'result', result: { scannedAt: 10, candidates: [], errors: [] } }
  ])
  expect(persistWorkspaceCleanupScanResult).toHaveBeenCalledWith(
    '/profile',
    { includeAllWorkspaces: true, scanId: 'scan-1' },
    { scannedAt: 10, candidates: [], errors: [] }
  )
  expect(cleanupFns.size).toBe(0)
})

it('aborts host work cleanly when the client disconnects mid-stream', async () => {
  const transportAbort = new AbortController()
  const emitted: unknown[] = []
  vi.mocked(scanWorkspaceCleanup).mockImplementation(async (_store, _args, options) => {
    transportAbort.abort()
    expect(options?.signal?.aborted).toBe(true)
    throw new WorkspaceCleanupScanCancelledError()
  })
  const runtime = {
    requireStore: () => ({ getProfileStorageDirectory: () => '/profile' }),
    getExistingOrchestrationDb: () => null,
    registerOwnedSubscriptionCleanup: (_id: string, fn: () => void) => ({
      releaseIfCurrent: fn
    })
  }
  await expect(
    WORKSPACE_CLEANUP_SCAN_STREAM_METHOD.handler(
      { includeAllWorkspaces: true, scanId: 'scan-cancel' },
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only these runtime members.
      { runtime, signal: transportAbort.signal } as unknown as Parameters<
        typeof WORKSPACE_CLEANUP_SCAN_STREAM_METHOD.handler
      >[1],
      (frame) => emitted.push(frame)
    )
  ).resolves.toBeUndefined()
  expect(emitted).toEqual([])
  expect(persistWorkspaceCleanupScanResult).not.toHaveBeenCalled()
})

it('reads the host persisted scan snapshot via getCachedScan', async () => {
  const cached = { scannedAt: 42, candidates: [], errors: [] }
  vi.mocked(readWorkspaceCleanupScanSnapshot).mockResolvedValue(cached)
  const runtime = {
    requireStore: () => ({ getProfileStorageDirectory: () => '/profile' })
  }
  const result = await WORKSPACE_CLEANUP_CACHED_SCAN_METHOD.handler(
    undefined,
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler reads only runtime.requireStore.
    { runtime } as unknown as Parameters<typeof WORKSPACE_CLEANUP_CACHED_SCAN_METHOD.handler>[1]
  )
  expect(result).toEqual(cached)
  expect(readWorkspaceCleanupScanSnapshot).toHaveBeenCalledWith('/profile')
})
