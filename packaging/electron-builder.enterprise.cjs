const { existsSync } = require('node:fs')
const { resolve } = require('node:path')
const baseConfig = require('../config/electron-builder.config.cjs')

function cleanEnv(name) {
  const value = process.env[name]
  return value ? value.trim() : ''
}

const productName = cleanEnv('ONETOX_APP_NAME') || 'OneTox'
const appId = cleanEnv('ONETOX_APP_ID') || 'com.guxianglab.onetox'
const protocolScheme = (cleanEnv('ONETOX_PROTOCOL_SCHEME') || 'onetox').toLowerCase()
const winSignPublisher = cleanEnv('ONETOX_WIN_SIGN_PUBLISHER')

const repoRoot = resolve(__dirname, '..')
const defaultWinIcon = resolve(__dirname, 'assets/icon.ico')
const explicitWinIcon = cleanEnv('ONETOX_WIN_ICON')
const winIconPath =
  explicitWinIcon && existsSync(explicitWinIcon)
    ? explicitWinIcon
    : existsSync(defaultWinIcon)
      ? defaultWinIcon
      : null

const bundledConfigCandidate = resolve(__dirname, 'enterprise-config.json')
const explicitEnterpriseConfig = cleanEnv('ONETOX_ENTERPRISE_CONFIG')
const enterpriseConfigSource =
  explicitEnterpriseConfig && existsSync(explicitEnterpriseConfig)
    ? explicitEnterpriseConfig
    : existsSync(bundledConfigCandidate)
      ? bundledConfigCandidate
      : null

const nextWin = {
  ...baseConfig.win,
  executableName: productName,
  verifyUpdateCodeSignature: false,
  extraResources: [
    ...(baseConfig.win?.extraResources ?? []),
    ...(enterpriseConfigSource
      ? [{ from: enterpriseConfigSource, to: 'enterprise-config.json' }]
      : [])
  ]
}
if (winIconPath) {
  nextWin.icon = winIconPath
}
if (winSignPublisher) {
  nextWin.signtoolOptions = { publisherName: winSignPublisher }
} else {
  delete nextWin.signtoolOptions
}

// Guard against unused helper lint while retaining base relative resolution reference.
void repoRoot

/** @type {import('electron-builder').Configuration} */
module.exports = {
  ...baseConfig,
  appId,
  productName,
  protocols: [{ name: productName, schemes: [protocolScheme] }],
  publish: null,
  files: [...(baseConfig.files ?? []), '!packaging{,/**/*}'],
  win: nextWin,
  nsis: {
    ...baseConfig.nsis,
    artifactName: `${productName}-Setup-\${version}-\${arch}.\${ext}`,
    shortcutName: '${productName}',
    uninstallDisplayName: '${productName}'
  }
}
