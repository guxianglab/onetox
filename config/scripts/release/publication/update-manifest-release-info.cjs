const compatibilityContract = require('../../../../src/shared/remote-runtime/orcad-distribution/local-build-compatibility-contract.json')

// electron-builder spreads releaseInfo into every latest*.yml delivery manifest; packaging boots the
// daemon against this contract, so a manifest naming an older daemon protocol is never distributed.
function createUpdateManifestReleaseInfo() {
  return { vendor: { daemonProtocolVersion: compatibilityContract.daemonProtocolVersion } }
}

module.exports = { createUpdateManifestReleaseInfo }
