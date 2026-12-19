#!/usr/bin/env node

import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { compileWindowsRustExecutable } from './windows-rust-executable-build.mjs'

import {
  getWindowsCliLauncherName,
  getWindowsExecutableName
} from '../../../windows-package-architecture.cjs'

function readArg(name) {
  const index = process.argv.indexOf(name)
  return index !== -1 ? process.argv[index + 1] : undefined
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repoRoot = resolve(import.meta.dirname, '../../../..')
  const crateRoot = join(repoRoot, 'native', 'windows-cli-launcher')
  const iconPath = join(repoRoot, 'resources', 'build', 'icon.ico')
  const cliLauncherName = getWindowsCliLauncherName()
  const output = readArg('--output') ?? join(crateRoot, '.build', `${cliLauncherName}.exe`)
  for (const binName of [cliLauncherName, 'orca-administrator-restart']) {
    const outputPath =
      binName === cliLauncherName ? output : join(dirname(output), `${binName}.exe`)
    compileWindowsRustExecutable({
      repoRoot,
      crateRoot,
      binName,
      label:
        binName === cliLauncherName
          ? 'Windows CLI launcher'
          : 'Windows administrator restart launcher',
      fingerprintInputs: [
        join(crateRoot, 'src', 'administrator_status.rs'),
        join(crateRoot, 'src', 'administrator_restart.rs'),
        join(crateRoot, 'src', 'administrator_launcher.rs'),
        iconPath,
        join(repoRoot, 'config/scripts/native-build/windows/build-windows-cli-launcher.mjs')
      ],
      arch: readArg('--arch'),
      outputPath,
      buildEnv: (version) => ({
        ORCA_LAUNCHER_VERSION: version,
        ORCA_LAUNCHER_ICON: iconPath,
        ORCA_LAUNCHER_FILENAME: basename(outputPath),
        // Single source with electron-builder's win.executableName: the launcher finds the
        // packaged main program (OneTox.exe) by this name (see native/windows-cli-launcher).
        ORCA_TARGET_EXE_FILENAME: `${getWindowsExecutableName()}.exe`
      })
    })
  }
}
