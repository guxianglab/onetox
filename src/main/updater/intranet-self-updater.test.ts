import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  createIntranetSelfUpdaterController,
  createSelfUpdateStateHolder,
  type SelfUpdateController
} from './intranet-self-updater-controller'
import type { RemoteServerUpdaterAdapter } from '../runtime/hosts/management/remote-server-updater'

const updaterHarness = vi.hoisted(() => {
  type Listener = (payload: unknown) => void
  const listeners = new Map<string, Listener[]>()
  const calls: Record<string, Record<string, unknown>[]> = {
    setFeedURL: [],
    quitAndInstall: []
  }
  const fake = {
    logger: undefined,
    autoDownload: undefined,
    autoInstallOnAppQuit: undefined,
    allowDowngrade: undefined,
    currentVersion: '1.4.213',
    checkForUpdatesImpl: async () => {
      return { updateInfo: { version: '1.4.213' } }
    },
    downloadUpdateImpl: async () => {
      return ['C:/cache/orca-windows-setup.exe']
    },
    setFeedURL: (options: Record<string, unknown>) => {
      calls.setFeedURL.push(options)
    },
    on: (event: string, listener: Listener) => {
      const existing = listeners.get(event) ?? []
      existing.push(listener)
      listeners.set(event, existing)
      return fake
    },
    checkForUpdates: async () => fake.checkForUpdatesImpl(),
    downloadUpdate: async () => fake.downloadUpdateImpl(),
    quitAndInstall: (isSilent: boolean, isForceRunAfter: boolean) => {
      calls.quitAndInstall.push({ isSilent, isForceRunAfter })
    },
    emit: (event: string, payload: unknown) => {
      for (const listener of listeners.get(event) ?? []) {
        listener(payload)
      }
    }
  }
  return {
    fake,
    calls,
    reset: () => {
      listeners.clear()
      calls.setFeedURL = []
      calls.quitAndInstall = []
      fake.currentVersion = '1.4.213'
      fake.checkForUpdatesImpl = async () => ({ updateInfo: { version: '1.4.213' } })
      fake.downloadUpdateImpl = async () => ['C:/cache/orca-windows-setup.exe']
    }
  }
})

vi.mock('./electron-updater-loader', () => ({
  loadElectronUpdater: () => ({ autoUpdater: updaterHarness.fake })
}))

beforeEach(() => {
  updaterHarness.reset()
})

describe('createIntranetSelfUpdaterController', () => {
  it('configures the generic feed at runtime and disables any automatic download', async () => {
    const state = createSelfUpdateStateHolder()
    await createIntranetSelfUpdaterController('http://upd.internal/onetox', state)
    expect(updaterHarness.calls.setFeedURL).toEqual([
      { provider: 'generic', url: 'http://upd.internal/onetox' }
    ])
    expect(updaterHarness.fake.autoDownload).toBe(false)
    expect(updaterHarness.fake.autoInstallOnAppQuit).toBe(true)
    expect(updaterHarness.fake.allowDowngrade).toBe(false)
  })

  it('reports an offered update after checkForUpdates and tracks the state through events', async () => {
    const state = createSelfUpdateStateHolder()
    const log = vi.fn<(message: string) => void>()
    const controller = await createIntranetSelfUpdaterController('http://upd.internal', state, log)
    updaterHarness.fake.checkForUpdatesImpl = async () => {
      updaterHarness.fake.emit('update-available', { version: '1.4.214' })
      return { updateInfo: { version: '1.4.214' } }
    }
    const result = await controller.check()
    expect(result).toEqual({ available: true, version: '1.4.214', currentVersion: '1.4.213' })
    expect(state.state).toBe('update-available')
    expect(state.offeredVersion).toBe('1.4.214')
    expect(log).toHaveBeenCalledWith('update-available version=1.4.214 current=1.4.213')
    expect(controller.currentState()).toBe('update-available')
  })

  it('reports no update when the feed has nothing newer', async () => {
    const state = createSelfUpdateStateHolder()
    const controller = await createIntranetSelfUpdaterController('http://upd.internal', state)
    updaterHarness.fake.checkForUpdatesImpl = async () => {
      updaterHarness.fake.emit('update-not-available', { version: '1.4.213' })
      return { updateInfo: { version: '1.4.213' } }
    }
    const result = await controller.check()
    expect(result).toEqual({ available: false, version: null, currentVersion: '1.4.213' })
    expect(state.state).toBe('up-to-date')
    expect(state.offeredVersion).toBeNull()
  })

  it('forwards download progress as fractions and verifies before install', async () => {
    const state = createSelfUpdateStateHolder()
    const controller = await createIntranetSelfUpdaterController('http://upd.internal', state)
    updaterHarness.fake.checkForUpdatesImpl = async () => {
      updaterHarness.fake.emit('update-available', { version: '1.4.214' })
      return { updateInfo: { version: '1.4.214' } }
    }
    await controller.check()
    const progress: number[] = []
    updaterHarness.fake.downloadUpdateImpl = async () => {
      updaterHarness.fake.emit('download-progress', { percent: 55 })
      updaterHarness.fake.emit('update-downloaded', { version: '1.4.214' })
      return ['C:/cache/orca-windows-setup.exe']
    }
    await controller.download((fraction) => progress.push(fraction))
    expect(progress).toEqual([0.55, 1])
    expect(state.state).toBe('downloaded')

    controller.install({ silent: true, forceRunAfter: true })
    expect(updaterHarness.calls.quitAndInstall).toEqual([{ isSilent: true, isForceRunAfter: true }])
    expect(state.state).toBe('installing')
  })

  it('records updater errors in the state instead of losing them', async () => {
    const state = createSelfUpdateStateHolder()
    const controller = await createIntranetSelfUpdaterController('http://upd.internal', state)
    updaterHarness.fake.checkForUpdatesImpl = async () => {
      updaterHarness.fake.emit('error', new Error('ENOTFOUND upd.internal'))
      throw new Error('ENOTFOUND upd.internal')
    }
    await expect(controller.check()).rejects.toThrow('ENOTFOUND upd.internal')
    expect(state.state).toBe('error')
    expect(state.lastError).toBe('ENOTFOUND upd.internal')
  })
})

describe('createIntranetRemoteServerUpdaterAdapter', () => {
  async function createAdapter(): Promise<{
    adapter: RemoteServerUpdaterAdapter
    controller: SelfUpdateController
    state: ReturnType<typeof createSelfUpdateStateHolder>
  }> {
    const { createIntranetRemoteServerUpdaterAdapter } = await import('./intranet-self-updater')
    const state = createSelfUpdateStateHolder()
    const check = vi.fn(async () => ({
      available: true,
      version: '1.4.214',
      currentVersion: '1.4.213'
    }))
    const download = vi.fn(async () => {})
    const install = vi.fn()
    const controller: SelfUpdateController = {
      check,
      download,
      install,
      currentState: () => state.state
    }
    const adapter = createIntranetRemoteServerUpdaterAdapter({
      controller,
      state,
      appVersion: () => '1.4.213'
    })
    return { adapter, controller, state }
  }

  it('maps snapshots to the RPC contract honestly', async () => {
    const { adapter, state } = await createAdapter()
    expect(await adapter.getSnapshot('runtime-1')).toEqual({
      appVersion: '1.4.213',
      runtimeId: 'runtime-1',
      support: { installMode: 'automatic', automatic: true },
      status: { state: 'idle' }
    })
    state.state = 'downloaded'
    state.offeredVersion = '1.4.214'
    expect((await adapter.getSnapshot('runtime-1')).status).toEqual({
      state: 'downloaded',
      version: '1.4.214'
    })
  })

  it('narrow check options instead of trusting arbitrary RPC records', async () => {
    const { adapter, controller } = await createAdapter()
    await adapter.check('runtime-1', {
      includePrerelease: true,
      targetTag: 'v1.4.214',
      unexpected: 'field'
    })
    expect(controller.check).toHaveBeenCalledWith({
      includePrerelease: true,
      includePerfPrerelease: false,
      ignoreUpdateDelay: false,
      targetTag: 'v1.4.214'
    })
  })

  it('installs only from the downloaded state and only the offered version', async () => {
    const { adapter, controller, state } = await createAdapter()
    state.state = 'update-available'
    state.offeredVersion = '1.4.214'
    expect(await adapter.install('runtime-1', { expectedVersion: '1.4.214' })).toEqual({
      installed: false,
      reason: expect.stringContaining('no downloaded update')
    })
    expect(controller.install).not.toHaveBeenCalled()

    state.state = 'downloaded'
    expect(await adapter.install('runtime-1', { expectedVersion: '1.4.215' })).toEqual({
      installed: false,
      reason: 'downloaded update is 1.4.214, not 1.4.215'
    })
    expect(controller.install).not.toHaveBeenCalled()

    expect(await adapter.install('runtime-1', { expectedVersion: '1.4.214' })).toEqual({
      installed: true
    })
    expect(controller.install).toHaveBeenCalledWith({ silent: true, forceRunAfter: true })
  })
})

describe('configureIntranetSelfUpdater', () => {
  async function freshModules() {
    vi.resetModules()
    const selfUpdater = await import('./intranet-self-updater')
    const remote = await import('../runtime/hosts/management/remote-server-updater')
    return { ...selfUpdater, ...remote }
  }

  it('registers nothing without a configured feed URL', async () => {
    const modules = await freshModules()
    modules.configureIntranetSelfUpdater({ appVersion: () => '1.4.213', isPackaged: true })
    expect(modules.isRemoteServerUpdaterConfigured()).toBe(false)
  })

  it('warns about a set but invalid feed URL and still registers nothing', async () => {
    const modules = await freshModules()
    const log = vi.fn<(message: string) => void>()
    modules.configureIntranetSelfUpdater({
      appVersion: () => '1.4.213',
      isPackaged: true,
      env: { ONETOX_UPDATE_FEED_URL: 'ftp://upd.internal' },
      log
    })
    expect(modules.isRemoteServerUpdaterConfigured()).toBe(false)
    expect(log).toHaveBeenCalledWith(
      'ONETOX_UPDATE_FEED_URL is set but not a valid http(s) URL; self-update stays disabled'
    )
  })

  it('registers the adapter once a usable feed URL is configured', async () => {
    const modules = await freshModules()
    modules.configureIntranetSelfUpdater({
      appVersion: () => '1.4.213',
      isPackaged: true,
      env: { ONETOX_UPDATE_FEED_URL: 'http://upd.internal/onetox' }
    })
    await vi.waitFor(() => expect(modules.isRemoteServerUpdaterConfigured()).toBe(true))
    const snapshot = await modules.getRemoteServerUpdaterSnapshot('runtime-1')
    expect(snapshot.support).toEqual({ installMode: 'automatic', automatic: true })
  })

  it('runs the non-interactive startup check only when opted in and packaged', async () => {
    const modules = await freshModules()
    updaterHarness.fake.checkForUpdatesImpl = async () => {
      updaterHarness.fake.emit('update-available', { version: '1.4.214' })
      return { updateInfo: { version: '1.4.214' } }
    }
    modules.configureIntranetSelfUpdater({
      appVersion: () => '1.4.213',
      isPackaged: true,
      env: {
        ONETOX_UPDATE_FEED_URL: 'http://upd.internal/onetox',
        ONETOX_SELF_UPDATE_STARTUP_CHECK: '1'
      }
    })
    await vi.waitFor(() =>
      expect(updaterHarness.calls.quitAndInstall).toEqual([
        { isSilent: true, isForceRunAfter: false }
      ])
    )
  })

  it('does not start a startup check when the opt-out env is unset or the app is unpackaged', async () => {
    for (const deps of [
      {
        appVersion: () => '1.4.213',
        isPackaged: true,
        env: { ONETOX_UPDATE_FEED_URL: 'http://upd.internal/onetox' }
      },
      {
        appVersion: () => '1.4.213',
        isPackaged: false,
        env: {
          ONETOX_UPDATE_FEED_URL: 'http://upd.internal/onetox',
          ONETOX_SELF_UPDATE_STARTUP_CHECK: '1'
        }
      }
    ]) {
      updaterHarness.reset()
      const modules = await freshModules()
      modules.configureIntranetSelfUpdater(deps)
      await vi.waitFor(() => expect(modules.isRemoteServerUpdaterConfigured()).toBe(true))
      expect(updaterHarness.calls.quitAndInstall).toEqual([])
    }
  })
})
