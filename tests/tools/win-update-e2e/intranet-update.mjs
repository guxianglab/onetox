// Intranet self-update proof on a real install (disposable CI runner only). Installs the old
// version, serves the new installer + electron-builder's own latest.yml from a plain HTTP
// directory (the production feed shape), launches the installed app with
// ONETOX_UPDATE_FEED_URL + ONETOX_SELF_UPDATE_STARTUP_CHECK=1, and proves the app checked the
// feed, downloaded the update through electron-updater, and completed the install — then boots
// the updated app under an isolated profile.
//
// Usage:
// node tests/tools/win-update-e2e/intranet-update.mjs \
//   --installer-old <setup.exe vN> --installer-new <setup.exe vN+1> \
//   [--manifest <latest.yml next to --installer-new>] [--out artifacts/intranet-update]
//   [--keep-install] [--feed-port 0] [--app-exit-timeout-ms 600000]

import { spawn, execFileSync } from 'node:child_process'
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parse as parseYaml } from 'yaml'
import { assertWin32 } from './platform-guard.mjs'
import { findAppProcesses } from './preflight.mjs'
import {
  locateInstalledExe,
  getExeVersion,
  getInstalledAppVersion,
  silentInstall,
  silentUninstall
} from './installer-steps.mjs'
import { readDaemonPidFiles, findDaemonProcesses, isPidAlive } from './daemon-processes.mjs'
import { launchInstalledApp, closeApp } from './app-driver.mjs'
import { startStaticFeedServer } from './static-feed-server.mjs'
import { runCommandSync } from './powershell-runner.mjs'

function arg(name) {
  const i = process.argv.indexOf(name)
  return i === -1 ? undefined : process.argv[i + 1]
}

function flag(name) {
  return process.argv.includes(name)
}

function log(message) {
  console.log(`[intranet-update] ${message}`)
}

function normalizeVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version ?? '')
  return match ? `${match[1]}.${match[2]}.${match[3]}` : null
}

function killPid(pid) {
  if (!Number.isInteger(pid) || pid <= 0) {
    return
  }
  try {
    execFileSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
  } catch {
    /* already dead */
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function scopedDaemonPids(userDataDir) {
  const pids = []
  for (const entry of readDaemonPidFiles(userDataDir)) {
    if (Number.isInteger(entry?.pid) && entry.pid > 0) {
      pids.push(entry.pid)
    }
  }
  for (const proc of findDaemonProcesses(userDataDir)) {
    if (Number.isInteger(proc?.pid) && proc.pid > 0) {
      pids.push(proc.pid)
    }
  }
  return [...new Set(pids)]
}

// The updater-spawned NSIS installer replaces Orca.exe long before the payload finishes
// copying, so a version match alone relaunches into a half-written install (run 49404085968:
// ENOENT on an app.asar.unpacked chunk). Wait until no installer process is alive and the
// install dir's file count is stable across two samples, then trust it.
//
// The installer itself relaunches the updated app with `--updated` when it finishes
// (owner's machine shows Orca.exe --updated), so that app process is NOT an installer: it is
// the completion signal, and it must be closed before the harness launches its own isolated
// instance (it runs on the real profile and holds the single-instance lock).
function listUpdateProcesses() {
  // Match by ExecutablePath/Name, never by CommandLine, and exclude the querying process
  // itself ($PID): this query's own command line contains the literals below, and a CommandLine
  // match would find the query every time and never settle (run 49419120278).
  const query = [
    `$procs = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {`,
    `  $_.ProcessId -ne $PID -and (`,
    `  ($_.Name -like 'orca-windows-setup*') -or`,
    `  ($_.ExecutablePath -like '*onetox-updater*') -or`,
    `  ($_.Name -eq 'Orca.exe' -and $_.CommandLine -like '*--updated*') })`,
    `$out = @($procs | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; name = $_.Name; commandLine = $_.CommandLine } })`,
    `ConvertTo-Json -InputObject @{ processes = $out } -Depth 3 -Compress`
  ].join('\n')
  const { stdout, stderr, code, error } = runCommandSync(query)
  // A failed query must not read as "settled"; report the installer as busy and let the
  // timeout surface the real problem.
  if (error || code !== 0) {
    throw new Error(`Failed to query update processes (exit ${code}): ${stderr || stdout || error?.message}`)
  }
  const trimmed = stdout.trim()
  const parsed = trimmed ? JSON.parse(trimmed) : { processes: [] }
  const raw = parsed?.processes ?? []
  const processes = Array.isArray(raw) ? raw : raw ? [raw] : []
  const installerBusy = processes.some(
    (proc) =>
      String(proc?.name ?? '').toLowerCase().startsWith('orca-windows-setup') ||
      String(proc?.commandLine ?? '').includes('onetox-updater')
  )
  const updatedAppPids = processes
    .filter((proc) => String(proc?.name ?? '').toLowerCase() === 'orca.exe')
    .map((proc) => Number(proc?.pid))
    .filter((pid) => Number.isInteger(pid) && pid > 0)
  return { installerBusy, updatedAppPids }
}

function fileCountUnder(dir) {
  const { stdout } = runCommandSync(
    `(Get-ChildItem -LiteralPath '${dir}' -Recurse -File -ErrorAction SilentlyContinue | Measure-Object).Count`
  )
  const count = Number(stdout.trim())
  return Number.isFinite(count) ? count : -1
}

async function waitForInstallSettled(targetVersion, timeoutMs) {
  const target = normalizeVersion(targetVersion)
  const deadline = Date.now() + timeoutMs
  let lastCount = -1
  let poll = 0
  while (Date.now() < deadline) {
    poll += 1
    const exe = locateInstalledExe()
    const installDir = exe ? path.dirname(exe) : null
    const versionOk = Boolean(exe) && normalizeVersion(getInstalledAppVersion(exe)) === target
    let busy = true
    try {
      busy = listUpdateProcesses().installerBusy
    } catch (error) {
      log(`update process query failed, treating as busy: ${error?.message ?? error}`)
    }
    const count = installDir ? fileCountUnder(installDir) : -1
    if (poll % 5 === 0 || (poll > 1 && count !== lastCount)) {
      log(`settle poll ${poll}: version=${versionOk ? 'ok' : 'pending'} installerBusy=${busy} fileCount=${count}`)
    }
    if (versionOk && !busy && count >= 0 && count === lastCount) {
      return exe
    }
    lastCount = count
    await delay(2000)
  }
  return null
}

/** Closes the installer-relaunched app (real profile, single-instance lock) before our own launch. */
async function closeInstallerRelaunchedApp() {
  let pids = []
  try {
    pids = listUpdateProcesses().updatedAppPids
  } catch {
    return
  }
  for (const pid of pids) {
    killPid(pid)
  }
  const deadline = Date.now() + 15_000
  while (pids.some((pid) => isPidAlive(pid)) && Date.now() < deadline) {
    await delay(500)
  }
  if (pids.some((pid) => isPidAlive(pid))) {
    log(`warning: installer-relaunched app still alive after kill: ${pids.join(', ')}`)
  }
}

function waitAppExit(child, timeoutMs) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        /* already gone */
      }
      resolve({ exited: false, code: null })
    }, timeoutMs)
    child.once('exit', (code) => {
      clearTimeout(timer)
      resolve({ exited: true, code })
    })
  })
}

function versionTriple(version) {
  const normalized = normalizeVersion(version)
  if (!normalized) {
    throw new Error(`unparseable version: ${version}`)
  }
  return normalized.split('.').map(Number)
}

function assertNewerThan(newVersion, oldVersion) {
  const next = versionTriple(newVersion)
  const prev = versionTriple(oldVersion)
  for (let i = 0; i < 3; i++) {
    if (next[i] !== prev[i]) {
      if (next[i] < prev[i]) {
        throw new Error(`--installer-new (${newVersion}) is older than --installer-old (${oldVersion})`)
      }
      return
    }
  }
  throw new Error(`--installer-new (${newVersion}) must differ from --installer-old (${oldVersion})`)
}

function readDirNames(dir) {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

const installerOld = arg('--installer-old')
const installerNew = arg('--installer-new')
const manifestPath =
  arg('--manifest') ??
  (installerNew ? path.join(path.dirname(path.resolve(installerNew)), 'latest.yml') : undefined)
const outDir = arg('--out') ?? 'artifacts/intranet-update'
const feedPort = Number(arg('--feed-port') ?? 0)
const keepInstall = flag('--keep-install')
const appExitTimeoutMs = Number(arg('--app-exit-timeout-ms') ?? 600_000)
const installPollTimeoutMs = Number(arg('--install-poll-timeout-ms') ?? 360_000)

if (!installerOld || !installerNew) {
  console.error(
    'usage: node tests/tools/win-update-e2e/intranet-update.mjs --installer-old <setup.exe> --installer-new <setup.exe> [--manifest latest.yml] [--out dir]'
  )
  process.exit(2)
}
if (!existsSync(installerOld) || !existsSync(installerNew)) {
  console.error('[intranet-update] missing installer file(s)')
  process.exit(2)
}

assertWin32('intranet-update')
const preExisting = findAppProcesses()
if (preExisting.length > 0) {
  console.error(
    `[intranet-update] refusing to run: an Orca app process this run did not start is already running: ${preExisting
      .map((p) => `${p.pid} ${p.path ?? ''}`)
      .join('; ')}`
  )
  process.exit(1)
}

const oldVersion = normalizeVersion(getExeVersion(path.resolve(installerOld)))
const newVersion = normalizeVersion(getExeVersion(path.resolve(installerNew)))
assertNewerThan(newVersion, oldVersion)
if (!manifestPath || !existsSync(manifestPath)) {
  console.error(
    `[intranet-update] electron-builder's latest.yml not found at ${manifestPath}; the feed must use the manifest packaging wrote (its sha512 covers the installer), never a harness-forged one`
  )
  process.exit(2)
}

// latest.yml is YAML — electron-builder's own manifest shape, never rewritten here.
const manifest = parseYaml(readFileSync(manifestPath, 'utf8'))
if (!manifest?.version || !manifest?.path || !manifest?.sha512) {
  console.error('[intranet-update] latest.yml is missing version/path/sha512; not a valid update manifest')
  process.exit(2)
}
if (normalizeVersion(manifest.version) !== newVersion) {
  console.error(
    `[intranet-update] latest.yml says ${manifest.version} but --installer-new is ${newVersion}; the feed would offer the wrong version`
  )
  process.exit(2)
}

const runDir = mkdtempSync(path.join(tmpdir(), 'orca-intranet-update-'))
mkdirSync(outDir, { recursive: true })
const feedDir = path.join(runDir, 'feed')
const requestLog = path.join(outDir, 'feed-requests.jsonl')
mkdirSync(feedDir, { recursive: true })

// The feed gets exactly what publishing puts there: the manifest, the installer under the
// manifest's own file name, and the blockmap when one exists.
copyFileSync(manifestPath, path.join(feedDir, 'latest.yml'))
copyFileSync(installerNew, path.join(feedDir, manifest.path))
const blockmapSource = `${path.resolve(installerNew)}.blockmap`
if (existsSync(blockmapSource)) {
  copyFileSync(blockmapSource, path.join(feedDir, `${manifest.path}.blockmap`))
}

const server = await startStaticFeedServer(feedDir, { logPath: requestLog, port: feedPort })
log(`feed server ${server.url} serving ${readDirNames(feedDir).join(', ')}`)

let installedExePath = null
let failure = null
let exit = { exited: false, code: null }
let stdoutText = ''
let userDataDir = null
let userDataDirAfter = null
let oldInstall = null

try {
  oldInstall = silentInstall(path.resolve(installerOld))
  log(`installed old version ${oldInstall.version} at ${oldInstall.exePath}`)
  installedExePath = oldInstall.exePath

  const stdoutPath = path.join(outDir, 'old-app-stdout.log')
  const stderrPath = path.join(outDir, 'old-app-stderr.log')
  const stdoutFd = openSync(stdoutPath, 'a')
  const stderrFd = openSync(stderrPath, 'a')
  userDataDir = path.join(runDir, 'userData-update')
  mkdirSync(userDataDir, { recursive: true })

  // The packaged app refuses ORCA_E2E_USER_DATA_DIR launches whose home is not the disposable
  // one (configure-process.ts), so the update-phase spawn isolates home exactly like
  // app-driver's launchInstalledApp does for the relaunch phase.
  const requestedIsolatedHome = path.join(userDataDir, 'home')
  mkdirSync(requestedIsolatedHome, { recursive: true })
  const isolatedHome = realpathSync.native(requestedIsolatedHome)

  const appChild = spawn(oldInstall.exePath, [], {
    env: {
      ...process.env,
      // The packaged main relocates userData; the updater's own cache sits under LOCALAPPDATA.
      ORCA_E2E_USER_DATA_DIR: userDataDir,
      ORCA_E2E_HOME_DIR: isolatedHome,
      HOME: isolatedHome,
      USERPROFILE: isolatedHome,
      ONETOX_UPDATE_FEED_URL: server.url,
      ONETOX_SELF_UPDATE_STARTUP_CHECK: '1',
      ORCA_STARTUP_DIAGNOSTICS: '1',
      ORCA_BACKGROUND_LAUNCH: '1'
    },
    stdio: ['ignore', stdoutFd, stderrFd]
  })
  log(`launched old app pid=${appChild.pid}; waiting for the self-update to quit it`)

  exit = await waitAppExit(appChild, appExitTimeoutMs)
  try {
    closeSync(stdoutFd)
    closeSync(stderrFd)
  } catch {
    /* already closed */
  }
  stdoutText = readFileSync(stdoutPath, 'utf8')

  const assertStdout = (needle, label) => {
    if (!stdoutText.includes(needle)) {
      throw new Error(`old app stdout is missing ${label} ("${needle}"); see ${stdoutPath}`)
    }
  }
  if (!exit.exited) {
    throw new Error(`old app never exited within ${appExitTimeoutMs}ms; see ${stdoutPath} / ${stderrPath}`)
  }
  assertStdout('update-available version=', 'the updater finding an update')
  assertStdout('update-downloaded version=', 'the updater completing the download')
  assertStdout('quitting to install', 'the app quitting into the installer')

  const updatedExe = await waitForInstallSettled(newVersion, installPollTimeoutMs)
  if (!updatedExe) {
    const found = locateInstalledExe()
    throw new Error(
      `install never settled at ${newVersion} within ${installPollTimeoutMs}ms (version now: ${found ? getInstalledAppVersion(found) : 'nothing'}; see evidence table)`
    )
  }
  installedExePath = updatedExe
  log(`installed version is now ${newVersion} at ${updatedExe}`)

  const requestPaths = server.requests.map((entry) => `${entry.method} ${entry.path}`)
  const sawRequest = (needle) => requestPaths.some((line) => line.includes(needle))
  if (!sawRequest('GET /latest.yml')) {
    throw new Error(`feed saw no latest.yml request: ${JSON.stringify(requestPaths)}`)
  }
  if (!sawRequest(`GET /${manifest.path}`)) {
    throw new Error(`feed saw no installer request (${manifest.path}): ${JSON.stringify(requestPaths)}`)
  }

  // The installer relaunches the updated app itself with `--updated` (real profile, holds the
  // single-instance lock); close it so our isolated launch proves the install boots, too.
  await closeInstallerRelaunchedApp()

  // The updated app must boot under an isolated profile.
  userDataDirAfter = path.join(runDir, 'userData-after')
  const launched = await launchInstalledApp({
    exePath: updatedExe,
    userDataDir: userDataDirAfter,
    diagDir: path.join(outDir, 'relaunch-diagnostics')
  })
  log('updated app opened its first window')
  try {
    await closeApp(launched.app)
  } catch {
    /* already closed */
  }
} catch (error) {
  failure = error
}

// Evidence table
const rows = [
  ['feed URL', server.url],
  ['feed files', readDirNames(feedDir).join(', ') || '(gone)'],
  ['feed requests', String(server.requests.length)],
  ['old app exited', exit.exited ? `yes (exit ${exit.code})` : 'NO — killed by harness timeout'],
  ['old version', oldVersion ?? '(unparseable)'],
  ['expected version', newVersion],
  ['installed version now', (() => {
    const exe = locateInstalledExe()
    return exe ? getInstalledAppVersion(exe) : '(none)'
  })()],
  ['stdout evidence', ['update-available version=', 'update-downloaded version=', 'quitting to install']
    .map((needle) => `${stdoutText.includes(needle) ? 'PASS' : 'FAIL'} ${needle}`)
    .join('; ')]
]
console.log('\n=== intranet self-update evidence ===')
for (const [label, value] of rows) {
  console.log(`${label.padEnd(24)} ${value}`)
}
console.log(
  `\nold app stdout: ${path.join(outDir, 'old-app-stdout.log')}\n` +
    `old app stderr: ${path.join(outDir, 'old-app-stderr.log')}\n` +
    `feed request log: ${requestLog}\n`
)

// Teardown: kill only harness-scoped daemons, stop the server, uninstall the owned install.
for (const dir of [userDataDir, userDataDirAfter]) {
  if (dir) {
    for (const pid of scopedDaemonPids(dir)) {
      killPid(pid)
    }
  }
}
await server.close()
if (!keepInstall && installedExePath) {
  try {
    const uninstalled = silentUninstall(path.dirname(installedExePath), { allowDefaultLocation: true })
    log(`uninstalled: ${uninstalled}`)
  } catch (error) {
    log(`uninstall failed (left ${installedExePath}): ${error?.message ?? error}`)
  }
}
try {
  rmSync(runDir, { recursive: true, force: true })
} catch {
  /* a leftover feed dir on a failed run is evidence-friendly */
}

if (failure) {
  console.error(`[intranet-update] FAIL: ${failure?.message ?? failure}`)
  process.exit(1)
}
log('PASS: the app checked the intranet feed, downloaded and installed the update, and the updated app boots')
process.exit(0)
