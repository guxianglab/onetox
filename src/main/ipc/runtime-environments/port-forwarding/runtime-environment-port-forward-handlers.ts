import { ipcMain } from 'electron'
import type { Store } from '../../../persistence/loading-store/store'

export function registerRuntimeEnvironmentPortForwardHandlers(_options: {
  getUserDataPath: () => string
  store: Pick<Store, 'getPairedPortForwards' | 'setPairedPortForwards'>
}): void {
  ipcMain.handle('runtimeEnvironments:listPortForwards', () => [])
  ipcMain.handle('runtimeEnvironments:addPortForward', () => {
    throw new Error('Paired port forwarding is not available in this build.')
  })
  ipcMain.handle('runtimeEnvironments:updatePortForward', () => {
    throw new Error('Paired port forwarding is not available in this build.')
  })
  ipcMain.handle('runtimeEnvironments:removePortForward', () => undefined)
  ipcMain.handle('runtimeEnvironments:ensurePortForward', () => {
    throw new Error('Paired port forwarding is not available in this build.')
  })
  ipcMain.handle('runtimeEnvironments:wslHostSharesLoopback', () => false)
  ipcMain.handle('runtimeEnvironments:endPortForwardSession', () => undefined)
  ipcMain.handle('runtimeEnvironments:takeRestoredPortForwardMoves', () => [])
}

export async function forgetPortForwardsOfRemovedEnvironments(
  _known: ReadonlySet<string> | null
): Promise<void> {}
