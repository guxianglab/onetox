import type { AuthInfo } from 'electron'

export type UpdaterUpdateInfo = {
  version: string
  minimumSystemVersion?: string | null
  files?: { url: string; sha512?: string; size?: number }[]
}

export type UpdaterDownloadedInfo = UpdaterUpdateInfo & {
  downloadedFile?: string
}

export type UpdaterDownloadProgress = {
  percent: number
}

export type ElectronAutoUpdater = {
  autoDownload: boolean
  allowDowngrade: boolean
  disableDifferentialDownload: boolean
  autoInstallOnAppQuit: boolean
  autoRunAppAfterInstall: boolean
  allowPrerelease: boolean
  logger: unknown
  setFeedURL(options: Record<string, unknown>): void
  checkForUpdates(): Promise<unknown>
  downloadUpdate(): Promise<unknown>
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void
  on(event: 'checking-for-update', listener: () => void): unknown
  on(event: 'update-available', listener: (info: UpdaterUpdateInfo) => void): unknown
  on(event: 'update-not-available', listener: (info: UpdaterUpdateInfo) => void): unknown
  on(event: 'download-progress', listener: (progress: UpdaterDownloadProgress) => void): unknown
  on(event: 'update-downloaded', listener: (info: UpdaterDownloadedInfo) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  on(
    event: 'login',
    listener: (authInfo: AuthInfo, callback: (username: string, password: string) => void) => void
  ): unknown
}

export function loadElectronAutoUpdater(): ElectronAutoUpdater {
  return {
    autoDownload: false,
    allowDowngrade: false,
    disableDifferentialDownload: false,
    autoInstallOnAppQuit: false,
    autoRunAppAfterInstall: false,
    allowPrerelease: false,
    logger: null,
    setFeedURL: () => {},
    checkForUpdates: async () => null,
    downloadUpdate: async () => [],
    quitAndInstall: () => {},
    on: () => undefined
  }
}
