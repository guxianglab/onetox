import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { app } from 'electron'
import { getEnterpriseBrandConfig, isEnterpriseEdition } from '../../shared/enterprise'
import { getMainE2EConfig } from './testing/e2e-config'
import { guardExternalOpensInE2E } from './testing/e2e-external-open-guard'

function hasExplicitUserDataDirSwitch(): boolean {
  if (app.commandLine.hasSwitch('user-data-dir')) {
    return true
  }
  return process.argv.some(
    (arg, index) =>
      arg.startsWith('--user-data-dir=') ||
      (arg === '--user-data-dir' && Boolean(process.argv[index + 1]?.trim()))
  )
}

export function configureDevUserDataPath(isDev: boolean): void {
  const e2eConfig = getMainE2EConfig()
  if (e2eConfig.userDataDir) {
    // Isolate each E2E launch from persisted profiles while leaving the real packaged profile untouched.
    const e2eHomeDir = process.env.ORCA_E2E_HOME_DIR ?? join(e2eConfig.userDataDir, 'home')
    // Imports can resolve homedir before Electron readiness; reject launches outside disposable Node home.
    if (!areSameE2EHomePath(homedir(), e2eHomeDir)) {
      throw new Error('Refusing to start E2E outside its disposable home boundary')
    }
    // macOS Electron reads home from the native user database, so set it before building Codex paths.
    mkdirSync(e2eHomeDir, { recursive: true, mode: 0o700 })
    app.setPath('home', e2eHomeDir)
    app.setPath('userData', e2eConfig.userDataDir)
    guardExternalOpensInE2E()
    return
  }

  const brand = getEnterpriseBrandConfig()
  if (!isDev) {
    if (isEnterpriseEdition()) {
      // Ignore inherited ORCA_USER_DATA_PATH (e.g. from an upstream Orca terminal) so packaged OneTox never falls into %APPDATA%\orca.
      const explicitOneToxUserDataPath = process.env.ONETOX_USER_DATA_PATH?.trim()
      if (!hasExplicitUserDataDirSwitch()) {
        app.setPath(
          'userData',
          explicitOneToxUserDataPath
            ? resolve(explicitOneToxUserDataPath)
            : join(app.getPath('appData'), brand.userDataDirName)
        )
      }
      process.env.ORCA_USER_DATA_PATH = app.getPath('userData')
    }
    return
  }
  const overrideUserDataPath =
    process.env.ONETOX_USER_DATA_PATH?.trim() || process.env.ORCA_DEV_USER_DATA_PATH?.trim()
  if (overrideUserDataPath) {
    // Why: run-electron-vite-dev.mjs resolves a per-worktree (or shared orca-dev) profile here; repros also pass isolated ones.
    app.setPath('userData', overrideUserDataPath)
    process.env.ORCA_USER_DATA_PATH = app.getPath('userData')
    return
  }
  // Why: launches that bypass the dev runner still need a dev-only path, or they overwrite the packaged app's runtime pointer under userData and break the CLI.
  app.setPath('userData', join(app.getPath('appData'), brand.devUserDataDirName))
  process.env.ORCA_USER_DATA_PATH = app.getPath('userData')
}

function areSameE2EHomePath(left: string, right: string): boolean {
  const normalizedLeft = resolve(left)
  const normalizedRight = resolve(right)
  return process.platform === 'win32'
    ? normalizedLeft.toLowerCase() === normalizedRight.toLowerCase()
    : normalizedLeft === normalizedRight
}
