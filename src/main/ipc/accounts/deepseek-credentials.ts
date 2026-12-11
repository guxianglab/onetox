import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import {
  clearDeepSeekApiKeyCredential,
  getDeepSeekCredentialsStatus,
  saveDeepSeekApiKeyCredential
} from '../../deepseek/deepseek-credential-commands'

export function registerDeepSeekCredentialsHandlers(
  ipc: IpcHandleRegistrar = ipcMain
): void {
  ipc.handle('deepseekCredentials:getStatus', () => getDeepSeekCredentialsStatus())
  ipc.handle('deepseekCredentials:saveApiKey', (_event, key: unknown) =>
    saveDeepSeekApiKeyCredential(null, key)
  )
  ipc.handle('deepseekCredentials:clearApiKey', () => clearDeepSeekApiKeyCredential(null))
}
