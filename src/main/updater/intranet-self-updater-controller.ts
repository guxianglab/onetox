// The intranet self-update controller: everything the app's own update path needs from
// electron-updater, behind a narrow interface. The enterprise build keeps self-update from a
// plain intranet HTTP directory (owner decision 2026-12-14); the public update source stays
// removed. electron-updater is loaded lazily and only when a feed URL is configured, so a
// machine without a source never touches the updater at all.
import type { AppUpdater, UpdateCheckResult } from 'electron-updater'
import { loadElectronUpdater } from './electron-updater-loader'

export type SelfUpdateCheckOptions = {
  includePrerelease?: boolean
  includePerfPrerelease?: boolean
  ignoreUpdateDelay?: boolean
  targetTag?: string
}

export type SelfUpdateCheckResult = {
  available: boolean
  /** The version the feed offers, when a check completed. */
  version: string | null
  currentVersion: string
}

export type SelfUpdateController = {
  /** Runs one check against the configured feed. Resolves after the state settles. */
  check: (options?: SelfUpdateCheckOptions) => Promise<SelfUpdateCheckResult>
  /** Downloads the offered update; resolves when the installer is fully cached. */
  download: (onProgress?: (fraction: number) => void) => Promise<void>
  /** Quits the app and runs the downloaded installer. */
  install: (options: { silent: boolean; forceRunAfter: boolean }) => void
  /** The last observed state, for the updater status snapshot. */
  currentState: () => SelfUpdateState
}

export type SelfUpdateState =
  | 'idle'
  | 'checking'
  | 'update-available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error'

/** The offered version when the last check found one; also read by the status snapshot. */
export type SelfUpdateStateHolder = {
  state: SelfUpdateState
  offeredVersion: string | null
  lastError: string | null
}

export function createSelfUpdateStateHolder(): SelfUpdateStateHolder {
  return { state: 'idle', offeredVersion: null, lastError: null }
}

/**
 * Builds the real controller on electron-updater's Windows NsisUpdater. The feed URL is set at
 * runtime from ONETOX_UPDATE_FEED_URL; the packaged app-update.yml only declares "generic HTTP"
 * with a placeholder URL, so it must never be checked before setFeedURL replaced it — the flows
 * here only run when a URL is configured.
 */
export async function createIntranetSelfUpdaterController(
  feedUrl: string,
  state: SelfUpdateStateHolder = createSelfUpdateStateHolder(),
  log: (message: string) => void = (message) => console.log(`[updater] ${message}`)
): Promise<SelfUpdateController> {
  const updater: AppUpdater = loadElectronUpdater().autoUpdater

  updater.logger = {
    info: (message) => log(String(message)),
    warn: (message) => log(String(message)),
    error: (message) => log(String(message))
  }
  // Downloading is a user (or explicit startup) decision, never automatic; a confirmed quit
  // may still finish the install because "later" must remain a real answer.
  updater.autoDownload = false
  updater.autoInstallOnAppQuit = true
  updater.allowDowngrade = false
  // The intranet feed serves one channel (latest.yml); prerelease routing has no meaning here.
  updater.setFeedURL({ provider: 'generic', url: feedUrl })

  let downloadProgressListener: ((fraction: number) => void) | null = null

  updater.on('checking-for-update', () => {
    state.state = 'checking'
  })
  updater.on('update-available', (info) => {
    state.state = 'update-available'
    state.offeredVersion = info.version
    // electron-updater types currentVersion as SemVer; every log line stays a plain string.
    const currentVersion = String(updater.currentVersion)
    log(`update-available version=${info.version} current=${currentVersion}`)
  })
  updater.on('update-not-available', (info) => {
    state.state = 'up-to-date'
    state.offeredVersion = null
    log(`update-not-available version=${info.version} current=${String(updater.currentVersion)}`)
  })
  updater.on('download-progress', (progress) => {
    state.state = 'downloading'
    downloadProgressListener?.(Math.min(Math.max(progress.percent / 100, 0), 1))
  })
  updater.on('update-downloaded', (info) => {
    state.state = 'downloaded'
    state.offeredVersion = info.version
    log(`update-downloaded version=${info.version}`)
  })
  updater.on('error', (error) => {
    state.state = 'error'
    state.lastError = error?.message ?? String(error)
    log(`error ${state.lastError}`)
  })

  return {
    async check(options) {
      state.lastError = null
      if (options?.includePrerelease || options?.includePerfPrerelease || options?.targetTag) {
        log('prerelease/target options are ignored: the intranet feed serves a single channel')
      }
      const result: UpdateCheckResult | null = await updater.checkForUpdates()
      const offered = result?.updateInfo.version ?? state.offeredVersion
      const available = state.state === 'update-available' || state.state === 'downloaded'
      return {
        available,
        version: available ? (offered ?? null) : null,
        // SemVer must not leak into the controller's string-typed result.
        currentVersion: String(updater.currentVersion)
      }
    },
    async download(onProgress) {
      downloadProgressListener = onProgress ?? null
      try {
        const result = await updater.downloadUpdate()
        if (!result) {
          throw new Error('no downloaded update: run a check that finds an update first')
        }
        onProgress?.(1)
      } finally {
        downloadProgressListener = null
      }
    },
    install({ silent, forceRunAfter }) {
      state.state = 'installing'
      // NsisUpdater runs the installer with `--updated /S` (and --force-run when asked);
      // quitting hands control to the installer, which closes this app itself.
      updater.quitAndInstall(silent, forceRunAfter)
    },
    currentState: () => state.state
  }
}
