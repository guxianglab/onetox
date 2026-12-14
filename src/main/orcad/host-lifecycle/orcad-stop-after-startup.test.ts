import { describe, expect, it, vi } from 'vitest'
import {
  closeRemoteServerUpdater,
  configureRemoteServerUpdater,
  type RemoteServerUpdaterSnapshot
} from '../../runtime/hosts/management/remote-server-updater'
import { installOrcadShutdownSignals } from './orcad-lifecycle'
import { stopOrcadAfterStartup } from './orcad-stop-after-startup'

/** A 1.4.300 server offered 1.4.301 whose download makes no progress, through the retained seam. */
async function serverWithStalledDownload(events: string[]) {
  const snapshot = (state: Record<string, unknown>): RemoteServerUpdaterSnapshot => ({
    appVersion: '1.4.300',
    runtimeId: 'runtime',
    support: { installMode: 'supervised-headless-serve', automatic: false },
    status: { state: 'idle', ...state }
  })
  const stopping = (): Error => new Error('The server is stopping; update work is not admitted.')
  let closed = false
  let cancelDownload: ((reason: unknown) => void) | null = null
  let latest: RemoteServerUpdaterSnapshot = snapshot({})
  // The retained adapter seam's shape; the runtime module keeps the adapter type internal.
  const updater: Parameters<typeof configureRemoteServerUpdater>[0] = {
    getSnapshot: async () => latest,
    check: () => {
      if (closed) {
        throw stopping()
      }
      latest = snapshot({ state: 'available', targetTag: 'v1.4.301' })
      return latest
    },
    download: () => {
      if (closed) {
        throw stopping()
      }
      events.push('download running')
      return new Promise((_resolve, reject) => {
        cancelDownload = (reason) => {
          cancelDownload = null
          events.push('download cancelled')
          reject(reason)
        }
      })
    },
    install: async () => ({ installed: false }),
    /** Stops admitting operations, cancels the one in flight and resolves once it has settled. */
    close: async () => {
      closed = true
      cancelDownload?.(stopping())
    }
  }
  configureRemoteServerUpdater(updater, 'supervised-headless-serve', false)
  updater.check('runtime', { targetTag: 'v1.4.301' })
  await vi.waitFor(async () =>
    expect((await updater.getSnapshot('runtime')).status.state).toBe('available')
  )
  try {
    Promise.resolve(updater.download('runtime')).catch(() => {})
  } catch {
    // The seam refuses synchronously once closed; the stall here is still open.
  }
  await vi.waitFor(() => expect(events).toEqual(['download running']))
  return updater
}

describe('a stop that arrives while startup is still finishing', () => {
  it('cancels a download a client already started, before startup resolves, and exits cleanly', async () => {
    const events: string[] = []
    const updater = await serverWithStalledDownload(events)
    // RPC already serves; readiness, and so startup, has not finished.
    const startup = Promise.withResolvers<{ stop: () => Promise<void> }>()
    const exited = Promise.withResolvers<number>()
    const requestShutdown = installOrcadShutdownSignals(
      () => stopOrcadAfterStartup(startup.promise),
      15_000,
      { exit: (code) => exited.resolve(code) }
    )

    requestShutdown('SIGTERM')

    await vi.waitFor(() => expect(events).toEqual(['download running', 'download cancelled']))
    expect(() => updater.download('runtime')).toThrow(/stopping/)
    events.push('startup finished')
    startup.resolve({
      stop: async () => {
        await closeRemoteServerUpdater()
        events.push('runtime stopped')
      }
    })

    await expect(exited.promise).resolves.toBe(0)
    expect(events).toEqual([
      'download running',
      'download cancelled',
      'startup finished',
      'runtime stopped'
    ])
  })
})

describe('a managed stop that is still preparing', () => {
  it('cancels update work and admits none while the preparation is unfinished', async () => {
    const events: string[] = []
    const updater = await serverWithStalledDownload(events)
    const preparation = Promise.withResolvers<void>()
    const exited = Promise.withResolvers<number>()
    const requestShutdown = installOrcadShutdownSignals(
      () => stopOrcadAfterStartup(Promise.resolve({ stop: async () => {} })),
      15_000,
      { exit: (code) => exited.resolve(code) }
    )

    requestShutdown('stop request', undefined, 0, {
      run: () => preparation.promise,
      deadlineMs: 10_000
    })

    await vi.waitFor(() => expect(events).toEqual(['download running', 'download cancelled']))
    expect(() => updater.check('runtime', { targetTag: 'v1.4.301' })).toThrow(/stopping/)
    events.push('preparation finished')
    preparation.resolve()

    await expect(exited.promise).resolves.toBe(0)
  })
})
