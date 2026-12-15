const { rmSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

// Owner decision 2026-12-14: enterprise builds keep self-update from a plain intranet HTTP
// directory (electron-updater's generic provider). electron-builder only writes a GitHub
// app-update.yml (inferred from the package homepage) — dead public-release metadata this build
// must not ship, so afterPack deletes it and writes this one instead. The placeholder URL is
// never contacted: the app fills the real feed URL at runtime from ONETOX_UPDATE_FEED_URL
// (enterprise-config.json "updateFeedUrl") and only talks to electron-updater once it is set.
// No publisherName on purpose: electron-updater checks Authenticode signatures only when
// publisherName is present (electron-updater/out/NsisUpdater.js verifySignature), which is what
// lets unsigned intranet installers install; integrity rides on the latest.yml sha512 the
// updater verifies against the downloaded installer.
const INTRANET_APP_UPDATE_YAML = [
  'provider: generic',
  // Placeholder only; the real feed URL is set at runtime from ONETOX_UPDATE_FEED_URL.
  'url: http://intranet-update.invalid/feed',
  'updaterCacheDirName: onetox-updater',
  ''
].join('\n')

/** Replaces whatever update config packaging produced with the intranet generic-HTTP one. */
function writeIntranetAppUpdateYml(resourcesDir) {
  const target = join(resourcesDir, 'app-update.yml')
  rmSync(target, { force: true })
  writeFileSync(target, INTRANET_APP_UPDATE_YAML)
}

module.exports = { INTRANET_APP_UPDATE_YAML, writeIntranetAppUpdateYml }
