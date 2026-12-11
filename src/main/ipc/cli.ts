import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import type { CliInstallStatus } from '../../shared/cli/cli-install-types'
import { CliInstaller } from '../cli/cli-installer'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import {
  hydrateShellPath,
  mergePathSegments
} from '../startup/shell-environment/hydrate-shell-path'

const localCliRegistrationQueues = new Map<string, Promise<void>>()

function runLocalCliRegistrationOperation<T>(operation: () => Promise<T>): Promise<T> {
  return runKeyedSerializedOperation(localCliRegistrationQueues, 'local', operation)
}

async function hydrateLocalShellPathForCli(force = false): Promise<void> {
  if (process.platform === 'win32') {
    return
  }
  // Match terminal PATH rather than the sparse environment inherited by GUI Electron.
  const hydration = await hydrateShellPath(force ? { force: true } : undefined)
  if (hydration.ok) {
    mergePathSegments(hydration.segments)
  }
}

/** Local CLI install status; hydration matches the terminal PATH before probing. */
export async function readLocalCliInstallStatus(): Promise<CliInstallStatus> {
  await hydrateLocalShellPathForCli()
  return new CliInstaller().getStatus()
}

export async function removeLocalCliRegistration(): Promise<CliInstallStatus> {
  await hydrateLocalShellPathForCli()
  return runLocalCliRegistrationOperation(() => new CliInstaller().remove())
}

export function registerCliHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle('cli:getInstallStatus', async (): Promise<CliInstallStatus> => {
    await hydrateLocalShellPathForCli()
    return new CliInstaller().getStatus()
  })

  ipc.handle('cli:install', async (): Promise<CliInstallStatus> => {
    await hydrateLocalShellPathForCli(true)
    return runLocalCliRegistrationOperation(() => new CliInstaller().install())
  })

  ipc.handle('cli:remove', removeLocalCliRegistration)
}
