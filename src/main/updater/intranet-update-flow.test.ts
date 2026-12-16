import { describe, expect, it, vi } from 'vitest'
import type { MessageBoxOptions, MessageBoxReturnValue } from 'electron'
import {
  runCheckForUpdatesFlow,
  runStartupSelfUpdateFlow,
  type IntranetUpdateFlowDeps,
  type UpdaterFlowCopy
} from './intranet-update-flow'
import type { SelfUpdateController } from './intranet-self-updater-controller'

const copy: UpdaterFlowCopy = {
  title: 'Check for Updates',
  notConfigured: 'not-configured',
  notConfiguredDetail: 'not-configured-detail',
  invalidFeed: 'invalid-feed',
  invalidFeedDetail: 'invalid-feed {{value}}',
  upToDate: 'up-to-date {{version}}',
  updateAvailable: 'available {{version}} (current {{current}})',
  downloadAndInstall: 'Download and Install',
  notNow: 'Not Now',
  downloaded: 'downloaded {{version}}',
  restartNow: 'Restart Now',
  installOnQuit: 'install-on-quit',
  failed: 'failed'
}

type RecordedDialog = { options: MessageBoxOptions }

function messageOf(dialog: RecordedDialog): string {
  return String(dialog.options.message)
}

type FakeDeps = IntranetUpdateFlowDeps & {
  dialogs: RecordedDialog[]
  progressBar: (number | null)[]
}

function createFakeDeps(
  overrides: {
    check?: IntranetUpdateFlowDeps['check']
    feed?: IntranetUpdateFlowDeps['feed']
  } = {},
  responses: number[] = []
): FakeDeps {
  const dialogs: RecordedDialog[] = []
  const progressBar: (number | null)[] = []
  const deps: FakeDeps = {
    dialogs,
    progressBar,
    copy,
    feed: { configured: true, invalidValue: null },
    showMessageBox: (options) => {
      dialogs.push({ options })
      const value: MessageBoxReturnValue = {
        response: responses.shift() ?? 0,
        checkboxChecked: false
      }
      return Promise.resolve(value)
    },
    setProgressBar: (progress) => {
      progressBar.push(progress)
    },
    check:
      overrides.check ??
      vi.fn(async () => ({ available: false, version: null, currentVersion: '1.4.213' })),
    download: vi.fn(async (onProgress?: (fraction: number) => void) => {
      onProgress?.(0.4)
      onProgress?.(1)
    }),
    installAndRestart: vi.fn()
  }
  if (overrides.feed) {
    deps.feed = overrides.feed
  }
  return deps
}

describe('runCheckForUpdatesFlow', () => {
  it('reports an unconfigured source honestly and never checks or downloads', async () => {
    const deps = createFakeDeps({ feed: { configured: false, invalidValue: null } })
    await runCheckForUpdatesFlow(deps)
    expect(deps.dialogs).toHaveLength(1)
    expect(messageOf(deps.dialogs[0])).toBe('not-configured')
    expect(deps.dialogs[0].options.detail).toBe('not-configured-detail')
    expect(deps.check).not.toHaveBeenCalled()
    expect(deps.download).not.toHaveBeenCalled()
  })

  it('reports a set-but-invalid feed value without checking', async () => {
    const deps = createFakeDeps({ feed: { configured: false, invalidValue: 'ftp://x' } })
    await runCheckForUpdatesFlow(deps)
    expect(deps.dialogs).toHaveLength(1)
    expect(messageOf(deps.dialogs[0])).toBe('invalid-feed')
    expect(deps.dialogs[0].options.detail).toBe('invalid-feed ftp://x')
    expect(deps.check).not.toHaveBeenCalled()
  })

  it('tells the truth when the app is already current', async () => {
    const deps = createFakeDeps()
    await runCheckForUpdatesFlow(deps)
    expect(deps.check).toHaveBeenCalledTimes(1)
    expect(messageOf(deps.dialogs[0])).toBe('up-to-date 1.4.213')
    expect(deps.download).not.toHaveBeenCalled()
    expect(deps.progressBar).toEqual([])
  })

  it('checks, asks, downloads with progress and restarts into the install on confirm', async () => {
    const deps = createFakeDeps(
      {
        check: vi.fn(async () => ({
          available: true,
          version: '1.4.214',
          currentVersion: '1.4.213'
        }))
      },
      [0, 0]
    )
    await runCheckForUpdatesFlow(deps)
    expect(deps.dialogs).toHaveLength(2)
    expect(messageOf(deps.dialogs[0])).toBe('available 1.4.214 (current 1.4.213)')
    expect(deps.dialogs[0].options.buttons).toEqual(['Download and Install', 'Not Now'])
    expect(deps.download).toHaveBeenCalledTimes(1)
    expect(deps.progressBar).toEqual([0.4, 1, null])
    expect(messageOf(deps.dialogs[1])).toBe('downloaded 1.4.214')
    expect(deps.dialogs[1].options.buttons).toEqual(['Restart Now', 'Not Now'])
    expect(deps.installAndRestart).toHaveBeenCalledTimes(1)
  })

  it('stops before downloading when the user declines, and does not install on "Not Now"', async () => {
    const availableCheck: IntranetUpdateFlowDeps['check'] = vi.fn(async () => ({
      available: true,
      version: '1.4.214',
      currentVersion: '1.4.213'
    }))
    const decline = createFakeDeps({ check: availableCheck }, [1])
    await runCheckForUpdatesFlow(decline)
    expect(decline.download).not.toHaveBeenCalled()
    expect(decline.installAndRestart).not.toHaveBeenCalled()

    const deferInstall = createFakeDeps({ check: availableCheck }, [0, 1])
    await runCheckForUpdatesFlow(deferInstall)
    expect(deferInstall.download).toHaveBeenCalledTimes(1)
    expect(deferInstall.installAndRestart).not.toHaveBeenCalled()
  })

  it('shows the updater error instead of failing silently', async () => {
    const deps = createFakeDeps({
      check: vi.fn(async () => {
        throw new Error('ECONNREFUSED')
      })
    })
    await runCheckForUpdatesFlow(deps)
    expect(deps.dialogs).toHaveLength(1)
    expect(deps.dialogs[0].options.type).toBe('error')
    expect(deps.dialogs[0].options.detail).toBe('ECONNREFUSED')
  })
})

describe('runStartupSelfUpdateFlow', () => {
  it('downloads and installs silently when an update is available', async () => {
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
      currentState: () => 'idle'
    }
    const log = vi.fn()
    await runStartupSelfUpdateFlow({ controller, log })
    expect(check).toHaveBeenCalledTimes(1)
    expect(download).toHaveBeenCalledTimes(1)
    expect(install).toHaveBeenCalledWith({ silent: true, forceRunAfter: false })
    expect(log).toHaveBeenCalledWith(
      'startup-check: update 1.4.214 downloaded; quitting to install'
    )
  })

  it('stops after an honest up-to-date log when no update exists', async () => {
    const check = vi.fn(async () => ({
      available: false,
      version: null,
      currentVersion: '1.4.213'
    }))
    const download = vi.fn(async () => {})
    const install = vi.fn()
    const controller: SelfUpdateController = {
      check,
      download,
      install,
      currentState: () => 'idle'
    }
    const log = vi.fn()
    await runStartupSelfUpdateFlow({ controller, log })
    expect(download).not.toHaveBeenCalled()
    expect(install).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalledWith('startup-check: up to date (current=1.4.213)')
  })

  it('reports a check failure instead of installing blindly', async () => {
    const check = vi.fn(async () => {
      throw new Error('404')
    })
    const download = vi.fn(async () => {})
    const install = vi.fn()
    const controller: SelfUpdateController = {
      check,
      download,
      install,
      currentState: () => 'idle'
    }
    await expect(runStartupSelfUpdateFlow({ controller, log: vi.fn() })).rejects.toThrow('404')
    expect(install).not.toHaveBeenCalled()
  })
})
