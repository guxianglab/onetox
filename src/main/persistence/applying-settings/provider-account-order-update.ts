import type { GlobalSettings } from '../../../shared/settings/global-settings-types'

/**
 * No ordered account providers remain (the managed-account rosters were removed), so a requested
 * providerAccountOrder names nothing and is dropped instead of persisted.
 */
export function applyProviderAccountOrderUpdate(
  _current: GlobalSettings,
  updates: Partial<GlobalSettings>
): void {
  if ('providerAccountOrder' in updates) {
    delete updates.providerAccountOrder
  }
}
