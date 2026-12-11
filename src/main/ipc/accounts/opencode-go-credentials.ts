import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  clearOpenCodeGoApiKey,
  hasOpenCodeGoApiKey,
  saveOpenCodeGoApiKey
} from '../../opencode/accounts/opencode-go-api-key-store'

async function getOpenCodeGoCredentialsStatus(): Promise<{ apiKeyConfigured: boolean }> {
  return { apiKeyConfigured: await hasOpenCodeGoApiKey() }
}

export function registerOpenCodeGoCredentialsHandlers(
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle('opencodeGoCredentials:getStatus', () => getOpenCodeGoCredentialsStatus())
  ipc.handle('opencodeGoCredentials:saveApiKey', async (_event, key: unknown) => {
    if (typeof key !== 'string') {
      throw new Error('OpenCode Go API key must be a string')
    }
    await saveOpenCodeGoApiKey(key)
    return getOpenCodeGoCredentialsStatus()
  })
  ipc.handle('opencodeGoCredentials:clearApiKey', async () => {
    await clearOpenCodeGoApiKey()
    return getOpenCodeGoCredentialsStatus()
  })
}
