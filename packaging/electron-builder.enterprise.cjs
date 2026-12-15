const { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } = require('node:fs')
const { join, resolve } = require('node:path')
const baseConfig = require('../config/electron-builder.config.cjs')
const { assertNotDarkBuild } = require('../config/dark-build-switches.cjs')
const {
  assertBundledRipgrepInstalled,
  finalizePackagedRipgrep,
  RIPGREP_PACKAGE_BIN_DIR
} = require('../config/bundled-ripgrep-resources.cjs')
const {
  minifyPackagedRuntimeNodeModules
} = require('../config/minify-packaged-runtime-node-modules.cjs')
const {
  assertPackagedNativeVariantsInstalled,
  assertProcessHostOutputBuilt,
  normalizeElectronArchitecture,
  prunePackagedRuntimeNodeModules,
  prunePackagedUnusedSharedFiles,
  verifyPackagedMainRuntimeDeps
} = require('../config/packaged-runtime-node-modules.cjs')
const {
  assertNoWindowsExecutablesInRuntimeNodeModules
} = require('../config/packaged-windows-only-runtime-files.cjs')
const { generateNodeCompileCache } = require('../config/scripts/generate-node-compile-cache.cjs')
const {
  assertPackagedDaemonEntryExists,
  verifyPackagedDaemonEntryBoots
} = require('../config/scripts/desktop-distribution/runtime-verification/verify-packaged-daemon-entry.cjs')
const {
  verifyPackagedMainChunks
} = require('../config/scripts/desktop-distribution/runtime-verification/verify-packaged-main-chunks.cjs')
const {
  verifyPackagedWindowsNodePty
} = require('../config/scripts/desktop-distribution/runtime-verification/verify-packaged-node-pty-job-ownership.cjs')
const {
  verifyPackagedPluginResources,
  verifyPackagedPluginTypings
} = require('../config/scripts/desktop-distribution/runtime-verification/verify-packaged-plugin-resources.cjs')
const {
  verifyPackagedRustTerminalHostBoots
} = require('../config/scripts/desktop-distribution/runtime-verification/verify-packaged-rust-terminal-host.cjs')
const {
  verifyPackagedWindowsAgentHook
} = require('../config/scripts/desktop-distribution/runtime-verification/verify-packaged-windows-agent-hook.cjs')
const {
  packageWindowsWerHelper
} = require('../config/scripts/desktop-distribution/windows/package-windows-wer-helper.cjs')
const {
  assertPackagedWindowsRegistryAddon
} = require('../config/scripts/native-build/windows/windows-registry-contract.cjs')
const {
  verifySkillsCliRuntime
} = require('../config/scripts/runtime-verification/skills-cli/verify-skills-cli-runtime.cjs')
const { writeIntranetAppUpdateYml } = require('../config/intranet-app-update.cjs')

function cleanEnv(name) {
  const value = process.env[name]
  return value ? value.trim() : ''
}

function isStrippedExtraResource(entry) {
  if (!entry || typeof entry !== 'object') {
    return false
  }
  const to = typeof entry.to === 'string' ? entry.to.replace(/\\/g, '/') : ''
  const from = typeof entry.from === 'string' ? entry.from.replace(/\\/g, '/') : ''
  if (to === 'relay' || to === 'onboarding/feature-wall' || to.startsWith('orcad')) {
    return true
  }
  return /(?:^|\/)(?:out\/relay|orcad|resources\/onboarding\/feature-wall)(?:$|\/)/.test(from)
}

function stampPackagedCliVersion(resourcesDir, version) {
  const packageJsonPath = join(resourcesDir, 'app.asar.unpacked', 'out', 'package.json')
  if (!existsSync(packageJsonPath)) {
    throw new Error(`Missing unpacked CLI package boundary: ${packageJsonPath}`)
  }
  const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
  writeFileSync(packageJsonPath, `${JSON.stringify({ ...packageJson, version }, null, 2)}\n`)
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

// Why: no SSH/WSL relay in the enterprise build, so only the host ripgrep ships.
const ENTERPRISE_RIPGREP_PLATFORMS = ['win32-x64']

const baseWinResources = (baseConfig.win?.extraResources ?? [])
  .filter((entry) => !isStrippedExtraResource(entry))
  .map((entry) =>
    entry && entry.from === RIPGREP_PACKAGE_BIN_DIR
      ? { ...entry, filter: ENTERPRISE_RIPGREP_PLATFORMS.map((platform) => `${platform}/**`) }
      : entry
  )

const nextWin = {
  ...baseConfig.win,
  executableName: productName,
  verifyUpdateCodeSignature: false,
  extraResources: [
    ...baseWinResources,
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

const nextAsarUnpack = (baseConfig.asarUnpack ?? []).filter(
  (entry) => entry !== 'out/mobile-web/**'
)

/** @type {import('electron-builder').Configuration} */
module.exports = {
  ...baseConfig,
  appId,
  productName,
  protocols: [{ name: productName, schemes: [protocolScheme] }],
  publish: null,
  files: [...(baseConfig.files ?? []), '!packaging{,/**/*}', '!out/mobile-web{,/**/*}'],
  asarUnpack: nextAsarUnpack,
  win: nextWin,
  nsis: {
    ...baseConfig.nsis,
    artifactName: `${productName}-Setup-\${version}-\${arch}.\${ext}`,
    shortcutName: '${productName}',
    uninstallDisplayName: '${productName}'
  },
  beforePack: (context) => {
    if (context.electronPlatformName !== 'win32') {
      throw new Error(
        `hard-slim enterprise packaging only supports win32 targets, got ${context.electronPlatformName}`
      )
    }
    assertNotDarkBuild([join(repoRoot, 'out', 'main')])
    assertPackagedNativeVariantsInstalled(context.electronPlatformName, context.arch)
    assertBundledRipgrepInstalled(repoRoot, ENTERPRISE_RIPGREP_PLATFORMS)
    assertProcessHostOutputBuilt()

    const arch = normalizeElectronArchitecture(context.arch)
    return Promise.all([
      import('../config/scripts/native-build/build-journal-file-lock.mjs').then(
        ({ buildJournalFileLock }) => {
          buildJournalFileLock(
            join(repoRoot, 'native', 'journal-file-lock', '.build', arch, 'journal-file-lock.exe'),
            arch,
            { glibcFloor: false }
          )
        }
      ),
      import('../config/scripts/native-build/build-orca-sidecar.mjs').then(
        ({ buildOrcaSidecar }) => {
          buildOrcaSidecar(
            join(repoRoot, 'native', 'orca-sidecar', '.build', `win32-${arch}`, 'orca-sidecar.exe'),
            arch,
            { platform: 'win32', optional: true }
          )
        }
      ),
      import('../config/scripts/native-build/build-orca-terminal-host.mjs').then(
        ({ buildOrcaTerminalHost }) => {
          buildOrcaTerminalHost(
            join(
              repoRoot,
              'native',
              'orca-terminal-host',
              '.build',
              `win32-${arch}`,
              'orca-terminal-host.exe'
            ),
            arch,
            { platform: 'win32', optional: false }
          )
        }
      )
    ])
  },
  afterPack: async (context) => {
    if (context.electronPlatformName !== 'win32') {
      throw new Error(
        `hard-slim enterprise packaging only supports win32 targets, got ${context.electronPlatformName}`
      )
    }
    packageWindowsWerHelper(context.appOutDir, context.packager.appInfo.productFilename)
    const resourcesDir = join(context.appOutDir, 'resources')
    if (!existsSync(resourcesDir)) {
      throw new Error(`Missing packaged resources directory: ${resourcesDir}`)
    }
    stampPackagedCliVersion(resourcesDir, context.packager.appInfo.version)
    prunePackagedRuntimeNodeModules(resourcesDir, context.electronPlatformName, context.arch)
    minifyPackagedRuntimeNodeModules(resourcesDir)
    prunePackagedUnusedSharedFiles(resourcesDir)
    // Intranet self-update (owner decision 2026-12-14): ship the generic-HTTP update config
    // whose feed URL the app fills at runtime; replaces any electron-builder-generated one.
    writeIntranetAppUpdateYml(resourcesDir)
    assertNoWindowsExecutablesInRuntimeNodeModules(resourcesDir, context.electronPlatformName)
    verifyPackagedMainRuntimeDeps(resourcesDir)
    verifyPackagedMainChunks(resourcesDir)

    const archEnumByNodeArch = { ia32: 0, x64: 1, armv7l: 2, arm64: 3 }
    const hostArchEnum = archEnumByNodeArch[process.arch]
    const canExecuteTargetArch = context.arch === hostArchEnum || context.arch === 4

    verifyPackagedWindowsNodePty(resourcesDir, context.arch, { canExecuteTargetArch })
    verifyPackagedWindowsAgentHook(resourcesDir, context.arch)
    assertPackagedWindowsRegistryAddon(resourcesDir, context.arch)
    verifySkillsCliRuntime(join(resourcesDir, 'app.asar.unpacked', 'out'), resourcesDir, {
      executeCommands: canExecuteTargetArch
    })
    if (canExecuteTargetArch) {
      verifyPackagedDaemonEntryBoots(resourcesDir)
    } else {
      assertPackagedDaemonEntryExists(resourcesDir)
    }
    verifyPackagedPluginResources(resourcesDir)
    verifyPackagedPluginTypings(resourcesDir)
    finalizePackagedRipgrep(resourcesDir, ENTERPRISE_RIPGREP_PLATFORMS)

    const agentBrowserDrivers = readdirSync(resourcesDir).filter((filename) =>
      filename.startsWith('agent-browser-')
    )
    if (agentBrowserDrivers.length === 0) {
      throw new Error(
        `No agent-browser driver in ${resourcesDir}; install with --cpu/--os for the target`
      )
    }
    for (const filename of agentBrowserDrivers) {
      chmodSync(join(resourcesDir, filename), 0o755)
    }

    const packagedTerminalHostBin = join(resourcesDir, 'bin', 'orca-terminal-host.exe')
    if (!existsSync(packagedTerminalHostBin)) {
      throw new Error(`Missing required packaged binary: ${packagedTerminalHostBin}`)
    }

    const packagedArch = normalizeElectronArchitecture(context.arch)
    verifyPackagedRustTerminalHostBoots(resourcesDir, {
      platform: context.electronPlatformName,
      arch: packagedArch,
      required: context.electronPlatformName === process.platform && packagedArch === process.arch
    })

    await generateNodeCompileCache({
      appOutDir: context.appOutDir,
      resourcesDir,
      platform: context.electronPlatformName,
      arch: packagedArch,
      productFilename: context.packager.appInfo.productFilename,
      executableName: context.packager.executableName
    })
  }
}
