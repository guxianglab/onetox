import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DesktopCore } from '../../core-desktop/desktop-core'
import { browserManager } from '../../browser/guest-lifecycle/manager/browser-manager'
import { KeybindingService } from '../../keybindings/keybinding-service'
import {
  initializeMainProcessKeybindings,
  type MainProcessKeybindingsSettings
} from './main-process-keybindings'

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

function storeWithSettings(settings: MainProcessKeybindingsSettings): {
  getSettings: () => MainProcessKeybindingsSettings
} {
  return { getSettings: () => settings }
}

function tempHome(): string {
  const homePath = mkdtempSync(join(tmpdir(), 'orca-keybindings-startup-'))
  homes.push(homePath)
  return homePath
}

describe('initializeMainProcessKeybindings', () => {
  it('assigns the keybinding service plugins and the main window readiness checks require', () => {
    const core = new DesktopCore()

    initializeMainProcessKeybindings(core, {
      store: storeWithSettings({ floatingTerminalEnabled: false }),
      homePath: tempHome()
    })

    expect(core.keybindings).toBeInstanceOf(KeybindingService)
  })

  it('feeds browser guests the live overrides map before the committed floating predicate', () => {
    const core = new DesktopCore()

    initializeMainProcessKeybindings(core, {
      store: storeWithSettings({
        keybindings: { 'worktree.navigateUp': ['Mod+Shift+K'] },
        floatingWorkspaceInSettings: true,
        floatingTerminalEnabled: true
      }),
      homePath: tempHome()
    })
    expect(setSettingsResolver).toHaveBeenCalledTimes(1)
    const guestSettings = setSettingsResolver.mock.calls[0]?.[0]()
    expect(guestSettings.keybindings?.['worktree.navigateUp']).toEqual(['Mod+Shift+K'])
    expect(guestSettings.floatingWorkspaceShortcutsActive).toBe(true)
  })

  it('keeps floating shortcuts inert when the cohort switches them off', () => {
    const core = new DesktopCore()

    initializeMainProcessKeybindings(core, {
      store: storeWithSettings({
        floatingWorkspaceInSettings: true,
        floatingTerminalEnabled: false
      }),
      homePath: tempHome()
    })

    const guestSettings = setSettingsResolver.mock.calls[0]?.[0]()
    expect(guestSettings.floatingWorkspaceShortcutsActive).toBe(false)
  })
})
