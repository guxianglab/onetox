import { ipcRenderer } from 'electron'
import type { PreflightRuntimeContext, RefreshAgentsResult } from './preflight-api'
import type { PreloadApi } from '../../api-types'

export const preflightApi = {
  check: (args?: {
    force?: boolean
    wakeWslDistro?: boolean
  }): Promise<{
    git: { installed: boolean }
    gh: { installed: boolean; authenticated: boolean }
    glab?: { installed: boolean; authenticated: boolean }
    gitea?: {
      configured: boolean
      authenticated: boolean
      account: string | null
      baseUrl: string | null
      tokenConfigured: boolean
    }
    linear: { connected: boolean }
  }> => ipcRenderer.invoke('preflight:check', args),
  detectAgents: (
    args?: PreflightRuntimeContext & {
      enabledOnly?: boolean
      wakeWslDistro?: boolean
      userInitiated?: boolean
    }
  ): Promise<string[]> => ipcRenderer.invoke('preflight:detectAgents', args),
  onWslDistroRunning: (callback: (distro: string) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, distro: string): void => callback(distro)
    ipcRenderer.on('preflight:wslDistroRunning', listener)
    return () => ipcRenderer.removeListener('preflight:wslDistroRunning', listener)
  },
  refreshAgents: (
    args?: PreflightRuntimeContext & {
      enabledOnly?: boolean
      wakeWslDistro?: boolean
      userInitiated?: boolean
    }
  ): Promise<RefreshAgentsResult> => ipcRenderer.invoke('preflight:refreshAgents', args),
  detectRemoteAgents: (args: { connectionId: string }): Promise<string[]> =>
    ipcRenderer.invoke('preflight:detectRemoteAgents', args),
  detectRemoteWindowsTerminalCapabilities: (args: {
    connectionId: string
  }): Promise<{
    wslAvailable: boolean
    wslDistros: string[]
    pwshAvailable: boolean
    gitBashAvailable: boolean
    hostPlatform: NodeJS.Platform | null
  }> => ipcRenderer.invoke('preflight:detectRemoteWindowsTerminalCapabilities', args)
} satisfies PreloadApi['preflight']
