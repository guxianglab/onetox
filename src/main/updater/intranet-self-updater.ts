// Startup wiring for the intranet self-update. Called once from main-process startup after the
// enterprise runtime overrides have been applied to process.env: a configured feed URL
// (ONETOX_UPDATE_FEED_URL, or updateFeedUrl in enterprise-config.json) registers the
// electron-updater-backed adapter behind the updater RPC surface; without a URL nothing is
// registered, no updater module is loaded and no update request ever leaves the machine.
import {
  readEnterpriseUpdateFeedEnvValue,
  resolveEnterpriseUpdateFeedUrl,
  ENTERPRISE_UPDATE_FEED_URL_ENV
} from '../../shared/enterprise'
import {
  configureRemoteServerUpdater,
  type RemoteServerUpdaterAdapter,
  type RemoteServerUpdaterSnapshot,
  type RemoteServerUpdateInstallOptions,
  type RemoteServerUpdateInstallResult,
  type UpdateCheckOptions
} from '../runtime/hosts/management/remote-server-updater'
import {
  createIntranetSelfUpdaterController,
  createSelfUpdateStateHolder,
  type SelfUpdateCheckOptions,
  type SelfUpdateController,
  type SelfUpdateStateHolder
} from './intranet-self-updater-controller'

/** Opt-in non-interactive check at startup (check, download, install, relaunch); used by the
 *  intranet update e2e and by deployments that want a hands-off update path. */
export const SELF_UPDATE_STARTUP_CHECK_ENV = 'ONETOX_SELF_UPDATE_STARTUP_CHECK'

export type IntranetSelfUpdateBundle = {
  feedUrl: string
  state: SelfUpdateStateHolder
  controller: Promise<SelfUpdateController>
}

let bundle: IntranetSelfUpdateBundle | null = null
let adapterRegistered = false

function defaultLog(message: string): void {
  console.log(`[updater] ${message}`)
}

/** One bundle per process: the electron-updater instance is global, so is our controller. */
export function getIntranetSelfUpdateBundle(feedUrl: string): IntranetSelfUpdateBundle {
  if (bundle?.feedUrl === feedUrl) {
    return bundle
  }
  const state = createSelfUpdateStateHolder()
  bundle = {
    feedUrl,
    state,
    controller: createIntranetSelfUpdaterController(feedUrl, state)
  }
  return bundle
}

function pickCheckOptions(options: UpdateCheckOptions | undefined): SelfUpdateCheckOptions {
  if (!options) {
    return {}
  }
  return {
    includePrerelease: options.includePrerelease === true,
    includePerfPrerelease: options.includePerfPrerelease === true,
    ignoreUpdateDelay: options.ignoreUpdateDelay === true,
    ...(typeof options.targetTag === 'string' && options.targetTag.length > 0
      ? { targetTag: options.targetTag }
      : {})
  }
}

function snapshotOf(
  runtimeId: string,
  state: SelfUpdateStateHolder,
  appVersion: string
): RemoteServerUpdaterSnapshot {
  return {
    appVersion,
    runtimeId,
    support: { installMode: 'automatic', automatic: true },
    status: {
      state: state.state,
      ...(state.offeredVersion ? { version: state.offeredVersion } : {}),
      ...(state.lastError ? { error: state.lastError } : {})
    }
  }
}

/**
 * Maps the controller onto the updater RPC adapter (updater.getStatus / check / download /
 * install). The electron-updater state events drive the snapshot, so every reader sees the
 * honest transition the updater is in — never a faked one.
 */
export function createIntranetRemoteServerUpdaterAdapter(deps: {
  controller: SelfUpdateController
  state: SelfUpdateStateHolder
  appVersion: () => string
}): RemoteServerUpdaterAdapter {
  const snapshot = (runtimeId: string): RemoteServerUpdaterSnapshot =>
    snapshotOf(runtimeId, deps.state, deps.appVersion())
  return {
    getSnapshot: (runtimeId) => snapshot(runtimeId),
    check: async (runtimeId, options) => {
      await deps.controller.check(pickCheckOptions(options))
      return snapshot(runtimeId)
    },
    download: async (runtimeId) => {
      await deps.controller.download()
      return snapshot(runtimeId)
    },
    install: async (
      _runtimeId: string,
      options?: RemoteServerUpdateInstallOptions
    ): Promise<RemoteServerUpdateInstallResult> => {
      const expectedVersion =
        typeof options?.expectedVersion === 'string' ? options.expectedVersion : null
      if (expectedVersion && deps.state.offeredVersion !== expectedVersion) {
        return {
          installed: false,
          reason: `downloaded update is ${deps.state.offeredVersion ?? 'unknown'}, not ${expectedVersion}`
        }
      }
      if (deps.state.state !== 'downloaded') {
        return {
          installed: false,
          reason: deps.state.lastError
            ? `updater in state ${deps.state.state}: ${deps.state.lastError}`
            : `no downloaded update (state ${deps.state.state}); run updater.check and updater.download first`
        }
      }
      deps.controller.install({ silent: true, forceRunAfter: true })
      return { installed: true }
    }
  }
}

export type ConfigureIntranetSelfUpdaterDeps = {
  appVersion: () => string
  isPackaged: boolean
  env?: Readonly<Record<string, string | undefined>>
  log?: (message: string) => void
}

/**
 * Registers the adapter when a usable feed URL is configured; otherwise leaves the updater
 * unavailable (RPC calls degrade to `remote_update_manual_required`, the menu entry reports
 * that no source is configured). Serve mode opts out: quitting to install would drop the
 * served session without warning.
 */
export function configureIntranetSelfUpdater(deps: ConfigureIntranetSelfUpdaterDeps): void {
  if (adapterRegistered) {
    return
  }
  const log = deps.log ?? defaultLog
  const env = deps.env ?? process.env
  const feedUrl = resolveEnterpriseUpdateFeedUrl(env)
  if (!feedUrl) {
    const rawValue = readEnterpriseUpdateFeedEnvValue(env)
    if (rawValue) {
      log(
        `${ENTERPRISE_UPDATE_FEED_URL_ENV} is set but not a valid http(s) URL; self-update stays disabled`
      )
    }
    return
  }
  adapterRegistered = true
  const next = getIntranetSelfUpdateBundle(feedUrl)
  void next.controller
    .then((controller) => {
      configureRemoteServerUpdater(
        createIntranetRemoteServerUpdaterAdapter({
          controller,
          state: next.state,
          appVersion: deps.appVersion
        }),
        'automatic'
      )
      if (deps.isPackaged && env[SELF_UPDATE_STARTUP_CHECK_ENV] === '1') {
        void import('./intranet-update-flow')
          .then(({ runStartupSelfUpdateFlow }) =>
            runStartupSelfUpdateFlow({ controller, log })
          )
          .catch((error) => log(`startup self-update failed: ${String(error)}`))
      }
    })
    .catch((error) => {
      log(`intranet self-update failed to load: ${String(error)}`)
    })
}
