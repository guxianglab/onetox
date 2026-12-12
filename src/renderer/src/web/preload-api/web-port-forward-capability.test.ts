import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/runtime/rpc/compatibility/runtime-compatibility-cache', () => ({
  readCachedRuntimeEnvironmentCapability: () => true
}))

const { withFallback } = await import('./web-fallback-api')
const { createRuntimeEnvironmentsApi } = await import('./runtime/web-runtime-environments-api')
const { registerServerPortForwardStateAccessor, serverForwardsPorts } =
  await import('@/lib/workspace-ports/server-port-forward-support')

afterEach(() => {
  vi.unstubAllGlobals()
})

// A browser cannot listen on a local port, so the web client must not claim it forwards a host's ports (#61841).
describe('web client port forwarding capability', () => {
  it('reports no paired-server port forwarding through the fallback proxy', () => {
    vi.stubGlobal('window', {
      api: withFallback({ runtimeEnvironments: createRuntimeEnvironmentsApi() }, [])
    })
    registerServerPortForwardStateAccessor(() => ({
      runtimeEnvironments: [{ id: 'paired' }]
    }))

    expect(serverForwardsPorts('paired')).toBe(false)
  })
})
