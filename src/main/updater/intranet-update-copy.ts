// The dialog copy for the check-for-updates flows, resolved through the main i18n catalog so
// the Windows dialogs follow the UI language like every other menu item.
import { translateMain } from '../i18n/main-i18n'
import type { UpdaterFlowCopy } from './intranet-update-flow'

export function loadUpdaterFlowCopy(): UpdaterFlowCopy {
  return {
    title: translateMain('updater.checkForUpdatesTitle', 'Check for Updates'),
    notConfigured: translateMain('updater.notConfigured', 'No update source is configured'),
    notConfiguredDetail: translateMain(
      'updater.notConfiguredDetail',
      'This build updates from the intranet update feed, but no feed URL is configured (ONETOX_UPDATE_FEED_URL, or "updateFeedUrl" in enterprise-config.json). Nothing was checked and no network request was made.'
    ),
    invalidFeed: translateMain('updater.invalidFeed', 'The configured update source is invalid'),
    invalidFeedDetail: translateMain(
      'updater.invalidFeedDetail',
      '"{{value}}" is not a valid http(s) URL, so it cannot be used as the update feed.'
    ),
    upToDate: translateMain('updater.upToDate', 'You are on the latest version ({{version}})'),
    updateAvailable: translateMain(
      'updater.updateAvailable',
      'Version {{version}} is available (current version {{current}}). Download and install it?'
    ),
    downloadAndInstall: translateMain('updater.downloadAndInstall', 'Download and Install'),
    notNow: translateMain('updater.notNow', 'Not Now'),
    downloaded: translateMain('updater.downloaded', 'Update {{version}} downloaded'),
    restartNow: translateMain('updater.restartNow', 'Restart Now'),
    installOnQuit: translateMain(
      'updater.installOnQuit',
      'Restart now to install, or keep working — the update installs the next time the app quits.'
    ),
    failed: translateMain('updater.failed', 'Checking for updates failed')
  }
}
