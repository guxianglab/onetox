// The check-for-updates user flows: the menu/tray entry (interactive, dialogs report what
// actually happens at every step) and the opt-in startup check (non-interactive, logs only).
// Both are honest about outcome and failure: nothing here pretends to check, and an error is
// surfaced, not swallowed. The module imports no Electron runtime code — dialogs and the
// taskbar progress arrive through deps, so the flows run in tests unchanged.
import type { MessageBoxOptions, MessageBoxReturnValue } from 'electron'
import type {
  SelfUpdateCheckResult,
  SelfUpdateController
} from './intranet-self-updater-controller'

export type UpdaterFlowCopy = {
  title: string
  notConfigured: string
  notConfiguredDetail: string
  invalidFeed: string
  invalidFeedDetail: string
  upToDate: string
  updateAvailable: string
  downloadAndInstall: string
  notNow: string
  downloaded: string
  restartNow: string
  installOnQuit: string
  failed: string
}

/** Replaces {{name}} placeholders; the same interpolation shape the i18n catalogs use. */
function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (found, name: string) =>
    Object.hasOwn(vars, name) ? (vars[name] ?? found) : found
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export type IntranetUpdateFlowDeps = {
  copy: UpdaterFlowCopy
  /** The update source state at the moment the user clicked; deciding is left to this flow. */
  feed: { configured: boolean; invalidValue: string | null }
  showMessageBox: (options: MessageBoxOptions) => Promise<MessageBoxReturnValue>
  /** Taskbar progress while the installer downloads; null clears it. */
  setProgressBar?: (progress: number | null) => void
  check: () => Promise<SelfUpdateCheckResult>
  download: (onProgress?: (fraction: number) => void) => Promise<void>
  installAndRestart: () => void
}

/**
 * The 检查更新 entry: without a configured source it says so and stops — no request is made,
 * nothing pretends to check. With one, it checks, asks before downloading, and offers to
 * restart into the install or defer it to the next quit (autoInstallOnAppQuit).
 */
export async function runCheckForUpdatesFlow(deps: IntranetUpdateFlowDeps): Promise<void> {
  const copy = deps.copy
  // A set-but-invalid value is the more informative answer: the operator did configure a source,
  // it just cannot be used. Only a truly absent value says "no source is configured".
  if (deps.feed.invalidValue) {
    await deps.showMessageBox({
      type: 'warning',
      title: copy.title,
      message: copy.invalidFeed,
      detail: interpolate(copy.invalidFeedDetail, { value: deps.feed.invalidValue }),
      noLink: true
    })
    return
  }
  if (!deps.feed.configured) {
    await deps.showMessageBox({
      type: 'info',
      title: copy.title,
      message: copy.notConfigured,
      detail: copy.notConfiguredDetail,
      noLink: true
    })
    return
  }
  try {
    const result = await deps.check()
    if (!result.available) {
      await deps.showMessageBox({
        type: 'info',
        title: copy.title,
        message: interpolate(copy.upToDate, { version: result.currentVersion }),
        noLink: true
      })
      return
    }
    const confirm = await deps.showMessageBox({
      type: 'question',
      title: copy.title,
      message: interpolate(copy.updateAvailable, {
        version: result.version ?? 'unknown',
        current: result.currentVersion
      }),
      buttons: [copy.downloadAndInstall, copy.notNow],
      defaultId: 0,
      cancelId: 1,
      noLink: true
    })
    if (confirm.response !== 0) {
      return
    }
    await deps.download((fraction) => deps.setProgressBar?.(fraction))
    deps.setProgressBar?.(null)
    const done = await deps.showMessageBox({
      type: 'info',
      title: copy.title,
      message: interpolate(copy.downloaded, { version: result.version ?? 'unknown' }),
      detail: copy.installOnQuit,
      buttons: [copy.restartNow, copy.notNow],
      defaultId: 0,
      cancelId: 1,
      noLink: true
    })
    if (done.response === 0) {
      deps.installAndRestart()
    }
  } catch (error) {
    deps.setProgressBar?.(null)
    await deps.showMessageBox({
      type: 'error',
      title: copy.title,
      message: copy.failed,
      detail: errorMessage(error),
      noLink: true
    })
  }
}

export type StartupSelfUpdateFlowDeps = {
  controller: SelfUpdateController
  log: (message: string) => void
}

/** Opt-in startup path: check, download, quit and install — every step logged, never silent.
 *  The installer runs without --force-run: relaunching belongs to the caller (the e2e harness
 * relaunches under its own isolated profile; a desktop user starts the app as usual). */
export async function runStartupSelfUpdateFlow(deps: StartupSelfUpdateFlowDeps): Promise<void> {
  const result = await deps.controller.check()
  if (!result.available) {
    deps.log(`startup-check: up to date (current=${result.currentVersion})`)
    return
  }
  deps.log(`startup-check: update ${result.version} available; downloading`)
  await deps.controller.download()
  deps.log(`startup-check: update ${result.version} downloaded; quitting to install`)
  deps.controller.install({ silent: true, forceRunAfter: false })
}
