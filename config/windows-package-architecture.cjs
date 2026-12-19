const WINDOWS_ARM64_BUILD_ENV = 'ORCA_WINDOWS_ARM64_BUILD'

function isWindowsArm64Build(env = process.env) {
  return env[WINDOWS_ARM64_BUILD_ENV] === '1'
}

function validateWindowsPackageArchitecture(platform, architecture, env = process.env) {
  if (platform !== 'win32') {
    return
  }
  const expectsArm64 = architecture === 'arm64'
  if (isWindowsArm64Build(env) !== expectsArm64) {
    throw new Error(
      `${WINDOWS_ARM64_BUILD_ENV} must be ${expectsArm64 ? '1' : 'unset'} ` +
        `for a Windows ${architecture} package`
    )
  }
}

const WINDOWS_EXECUTABLE_NAME = 'OneTox'
const WINDOWS_CLI_LAUNCHER_NAME = 'onetox'

// Single source for the packaged Windows main-program file name: electron-builder's
// win.executableName and every script/tool that must find, launch, or kill the main
// process (the CLI launcher crate receives it via ORCA_TARGET_EXE_FILENAME) read it here.
function getWindowsExecutableName() {
  return WINDOWS_EXECUTABLE_NAME
}

function getWindowsCliLauncherName() {
  return WINDOWS_CLI_LAUNCHER_NAME
}

function getWindowsInstallerArtifactName(env = process.env) {
  return isWindowsArm64Build(env)
    ? 'OneTox-windows-setup-arm64.${ext}'
    : 'OneTox-windows-setup.${ext}'
}

// Why: electron-updater reads latest.yml on every Windows arch; arm64 installs need their own manifest.
function getWindowsUpdateChannelPublishOptions(env = process.env) {
  return isWindowsArm64Build(env) ? { channel: 'latest-arm64' } : {}
}

// Why: 7-Zip 24 auto-applies ARM64 to arm64 .exe/.dll/.so/.dylib files that nsis-resources 3.4.1's nsis7z skips; BCJ2 preserves x64 ratio.
function applyWindowsInstallerArchiveFilter(env = process.env) {
  if (!env.ELECTRON_BUILDER_7Z_FILTER) {
    env.ELECTRON_BUILDER_7Z_FILTER = 'BCJ2'
  }
}

module.exports = {
  WINDOWS_ARM64_BUILD_ENV,
  WINDOWS_CLI_LAUNCHER_NAME,
  WINDOWS_EXECUTABLE_NAME,
  applyWindowsInstallerArchiveFilter,
  getWindowsCliLauncherName,
  getWindowsExecutableName,
  getWindowsInstallerArtifactName,
  getWindowsUpdateChannelPublishOptions,
  isWindowsArm64Build,
  validateWindowsPackageArchitecture
}
