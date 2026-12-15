import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'

const opened = vi.hoisted(() => ({ urls: new Array<string>() }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
vi.mock('@/store/index', () => ({ useAppStore: { getState: () => ({}) } }))
vi.mock('@/runtime/hosts/display/execution-host-display-label', () => ({
  selectExecutionHostDisplayLabel: () => 'Host'
}))
vi.mock('@/runtime/rpc/compatibility/runtime-capability-proof', () => ({
  runtimeEnvironmentSupportsCapability: async () => true
}))
vi.mock('@/lib/browser/navigation/http-link-routing', () => ({
  openSystemHttpLink: async (url: string) => {
    opened.urls.push(url)
  }
}))
vi.mock('./forwarded-url-system-browser-open', () => ({
  openForwardedUrlInSystemBrowser: async (url: string) => {
    opened.urls.push(url)
    return url
  }
}))

const { openServerLoopbackInSystemBrowser } = await import('./server-port-forward-open')
const { registerServerPortForwardStateAccessor } = await import('./server-port-forward-support')

const environments = [{ id: 'paired' }]

function stubApi() {
  const ensure = vi.fn(async (args: { environmentId: string; remotePort: number }) => ({
    entry: {
      id: 'pf-1',
      connectionId: args.environmentId,
      localPort: args.remotePort + 1,
      remoteHost: 'localhost',
      remotePort: args.remotePort
    },
    created: true
  }))
  vi.stubGlobal('window', {
    api: { runtimeEnvironments: { portForwards: { ensure } } }
  })
  return { ensure }
}

beforeEach(() => {
  registerServerPortForwardStateAccessor(() => ({ runtimeEnvironments: environments }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  opened.urls = []
})

describe('openServerLoopbackInSystemBrowser', () => {
  it('forwards a server localhost port and opens the forwarded URL', async () => {
    const { ensure } = stubApi()

    await openServerLoopbackInSystemBrowser('http://localhost:3000/', 'paired', null)

    expect(ensure).toHaveBeenCalledWith({ environmentId: 'paired', remotePort: 3000, verify: true })
    expect(opened.urls).toEqual(['http://localhost:3001/'])
  })

  it('forwards an IPv6 loopback literal too', async () => {
    const { ensure } = stubApi()

    await openServerLoopbackInSystemBrowser('http://[::1]:3000/', 'paired', null)

    expect(ensure).toHaveBeenCalledOnce()
  })

  it('says plainly that a web client cannot forward, instead of advising an update', async () => {
    vi.stubGlobal('window', { api: { runtimeEnvironments: {} } })

    await openServerLoopbackInSystemBrowser('http://localhost:8000/', 'paired', null)

    expect(opened.urls).toEqual([])
    expect(toast.error).toHaveBeenCalledWith(
      "Couldn't forward port 8000 from Host. Port forwarding is unavailable in the web client."
    )
  })
})
