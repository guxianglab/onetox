import { KeybindingService } from '../../keybindings/keybinding-service'
import { getUnavailableKeybindingActionIds } from '../../../shared/keybindings/keybinding-feature-gates'
import { areFloatingWorkspaceShortcutsActive } from '../../../shared/settings/floating-workspace-cohort'
import { browserManager } from '../../browser/guest-lifecycle/manager/browser-manager'
import type { DesktopCore } from '../../core-desktop/desktop-core'
import type { Store } from '../../persistence/loading-store/store'

export type MainProcessKeybindingsDeps = {
  store: Store
  homePath: string
}

/**
 * Construct the desktop keybinding service before plugins and the main window,
 * whose readiness checks require it. Restores the pre-trim startup order lost when
 * the account-services startup (which used to construct the service) was trimmed.
 */
export function initializeMainProcessKeybindings(
  core: DesktopCore,
  { store, homePath }: MainProcessKeybindingsDeps
): void {
  core.keybindings = new KeybindingService({
    homePath,
    getLegacyOverrides: () => store.getSettings().keybindings,
    legacyTabSwitchDefaults: store.getSettings().tabSwitchKeybindingSeed === 'legacy',
    legacySearchDefaults:
      (process.platform === 'darwin'
        ? store.getSettings().searchKeybindingSeed
        : store.getSettings().nonMacSearchKeybindingSeed) === 'legacy',
    getFloatingWorkspaceShortcutsActive: () =>
      areFloatingWorkspaceShortcutsActive(store.getSettings()),
    getUnavailableActionIds: () => getUnavailableKeybindingActionIds(store.getSettings())
  })
  // Map first, then the predicate committed with it, so guests never pair a stale map with it.
  browserManager.setSettingsResolver(() => ({
    keybindings: core.keybindings?.getOverrides(),
    floatingWorkspaceShortcutsActive: core.keybindings?.committedFloatingWorkspaceShortcutsActive()
  }))
}
