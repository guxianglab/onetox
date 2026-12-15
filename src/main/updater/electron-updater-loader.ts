// Loads electron-updater through a plain CommonJS require. The packaged app's copy lives in
// resources/node_modules and defines autoUpdater as a lazy getter via Object.defineProperty;
// through a dynamic import() the ESM namespace's named-export detection can miss that getter
// (leaving autoUpdater undefined), while require() hands back module.exports itself and the
// getter resolves at property access — the same mechanism every other packaged runtime
// dependency uses.
import { createRequire } from 'node:module'
import type { AppUpdater } from 'electron-updater'

export type ElectronUpdaterModule = { autoUpdater: AppUpdater }

export function loadElectronUpdater(): ElectronUpdaterModule {
  return createRequire(__filename)('electron-updater')
}
