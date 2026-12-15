import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearRuntimeCompatibilityCache } from '../compatibility/runtime-compatibility-cache'
import { createCompatibleRuntimeStatusResponse } from '../testing/runtime-compatibility-test-fixture'
import { callRuntimeRpc } from './runtime-rpc-call'

const environmentId = 'env-moved'

// Main, after another window's call taught it the host restarted: only the new runtime is accepted.
function stubEnvironment(statusRuntimeIds: string[], currentRuntimeId: string) {
  const sent: { method: string; expectedEnvironmentRuntimeId?: string }[] = []
  vi.stubGlobal('window', {
    api: {
      runtimeEnvironments: {
        call: async (request: { method: string; expectedEnvironmentRuntimeId?: string }) => {
          sent.push(request)
          if (request.method === 'status.get') {
            return createCompatibleRuntimeStatusResponse(statusRuntimeIds.shift())
          }
          return request.expectedEnvironmentRuntimeId === currentRuntimeId
            ? { id: request.method, ok: true, result: 'listed', _meta: { runtimeId: 'x' } }
            : {
                id: request.method,
                ok: false,
                error: { code: 'runtime_environment_changed', message: 'changed' }
              }
        }
      }
    }
  })
  return sent
}

afterEach(() => {
  vi.unstubAllGlobals()
  clearRuntimeCompatibilityCache()
})

describe('a call to an environment whose runtime moved', () => {
  it('reads the host’s status once more and retries a call pinned from that status', async () => {
    const sent = stubEnvironment(['old', 'new'], 'new')
    const target = { kind: 'environment' as const, environmentId }
    await expect(
      callRuntimeRpc(target, 'repo.list', undefined, { paramsForStatus: () => undefined })
    ).resolves.toBe('listed')
    expect(sent.map((request) => request.method)).toEqual([
      'status.get',
      'repo.list',
      'status.get',
      'repo.list'
    ])
  })

  it('re-reads the status but keeps a caller’s own pin as its fence', async () => {
    const sent = stubEnvironment(['old', 'new'], 'new')
    const target = { kind: 'environment' as const, environmentId }
    await expect(
      callRuntimeRpc(target, 'repo.list', undefined, { expectedEnvironmentRuntimeId: 'old' })
    ).rejects.toMatchObject({ code: 'runtime_environment_changed' })
    expect(sent.map((request) => request.method)).toEqual(['status.get', 'repo.list', 'status.get'])
  })
})
