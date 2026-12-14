import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DesktopCore } from '../../core-desktop/desktop-core'
import type { Store } from '../../persistence/loading-store/store'
import { browserManager } from '../../browser/guest-lifecycle/manager/browser-manager'
import { KeybindingService } from '../../keybindings/keybinding-service'
import { initializeMainProcessKeybindings } from './main-process-keybindings'

vi.mock('../../browser/guest-lifecycle/manager/browser-manager', () => ({
  browserManager: { setSettingsResolver: vi.fn() }
}))

const setSettingsResolver = vi.mocked(browserManager.setSettingsResolver)
const homes: string[] = []

afterEach(() => {
  setSettingsResolver.mockClear()
  for (const home of homes.splice(0)) {
    rmSync(home, { recursive: true, force: true })
  }
})

function storeWithSettings(settings: Record<string, unknown>): Store {
  return { getSettings: () => settings } as unknown as Store
}

function coreStub(): DesktopCore {
  return {} as unknown as DesktopCore
}

describe('initializeMainProcessKeybindings', () => {
  it('assigns the keybinding service plugins and the main window readiness checks require', () => {
    const homePath = mkdtempSync(join(tmpdir(), 'orca-keybindings-startup-'))
    homes.push(homePath)
    const core = coreStub()

    initializeMainProcessKeybindings(core, {
      store: storeWithSettings({}),
      homePath
    })

    expect(core.keybindings).toBeInstanceOf(KeybindingService)
  })

  it('feeds browser guests the live overrides map before the committed floating predicate', () => {
    const homePath = mkdtempSync(join(tmpdir(), 'orca-keybindings-startup-'))
    homes.push(homePath)
    const core = coreStub()

    initializeMainProcessKeybindings(core, {
      store: storeWithSettings({
        keybindings: { 'worktree.navigateUp': ['Mod+Shift+K'] },
        floatingWorkspaceInSettings: true,
        floatingTerminalEnabled: true
      }),
      homePath
    })

    expect(setSettingsResolver).toHaveBeenCalledTimes(1)
    const resolver = setSettingsResolver.mock.calls[0]?.[0] as () => {
      keybindings?: Record<string, string[]>
      floatingWorkspaceShortcutsActive?: boolean
    }
    const guestSettings = resolver()
    expect(guestSettings.keybindings?.['worktree.navigateUp']).toEqual(['Mod+Shift+K'])
    expect(guestSettings.floatingWorkspaceShortcutsActive).toBe(true)
  })

  it('keeps floating shortcuts inert when the cohort switches them off', () => {
    const homePath = mkdtempSync(join(tmpdir(), 'orca-keybindings-startup-'))
    homes.push(homePath)
    const core = coreStub()

    initializeMainProcessKeybindings(core, {
      store: storeWithSettings({
        floatingWorkspaceInSettings: true,
        floatingTerminalEnabled: false
      }),
      homePath
    })

    const resolver = setSettingsResolver.mock.calls[0]?.[0] as () => {
      floatingWorkspaceShortcutsActive?: boolean
    }
    expect(resolver().floatingWorkspaceShortcutsActive).toBe(false)
  })
})
