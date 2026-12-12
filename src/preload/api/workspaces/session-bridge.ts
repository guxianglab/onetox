import { ipcRenderer } from 'electron'
import type { PreloadApi } from '../../api-types'

export const sessionApi = {
  get: (hostId) => ipcRenderer.invoke('session:get', hostId),
  listHostIds: () => ipcRenderer.invoke('session:list-host-ids'),
  set: (args, hostId, options) => ipcRenderer.invoke('session:set', args, hostId, options),
  patch: (args, hostId, view) => ipcRenderer.invoke('session:patch', args, hostId, view),
  patchEntries: (args, hostId, view) =>
    ipcRenderer.invoke('session:patch-entries', args, hostId, undefined, view),
  closeTerminalSurface: (args) => ipcRenderer.invoke('session:close-terminal-surface', args),
  flush: () => ipcRenderer.invoke('session:flush'),
  readTerminalScrollback: (args) => ipcRenderer.invoke('session:read-terminal-scrollback', args)
} satisfies PreloadApi['session']
