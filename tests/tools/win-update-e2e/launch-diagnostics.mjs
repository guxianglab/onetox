// Launch-side evidence for packaged-app starts on disposable runners. Captures the
// launcher child's stderr/stdout and exit code, tracks ElectronApplication
// window/close events plus a PID liveness trail, and after an early exit collects
// Windows crash evidence (Application event log, WER dumps) and the app's own logs.
// Diagnostics only: harness assertions are untouched, and every probe is guarded so
// a disposed or wedged Playwright connection cannot mask the original launch error.

import {
  closeSync,
  cpSync,
  existsSync,
  fstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  statSync,
  writeFileSync
} from 'node:fs'
import path from 'node:path'
import { runCommandSync } from './powershell-runner.mjs'
import { isPidAlive } from './daemon-processes.mjs'

const RING_LINE_LIMIT = 400
const STREAM_TAIL_CHARS = 8_000
const FILE_TAIL_CHARS = 2_000
const FILE_TAIL_FILE_LIMIT = 6
const MAIN_PID_RESOLVE_TIMEOUT_MS = 5_000
const LIVENESS_POLL_MS = 2_000
const MAX_COPIED_LOG_BYTES = 8 * 1024 * 1024
const MAX_COPIED_DUMP_BYTES = 64 * 1024 * 1024

/**
 * Attach launch diagnostics to a freshly launched ElectronApplication. The handle
 * stays cheap while the test runs (ring buffers + a bounded PID trail) and can dump
 * full evidence with collect() once a launch failure has happened.
 */
export function createLaunchDiagnostics({ app, userDataDir, label = 'installed-app' }) {
  const state = {
    label,
    launcherPid: null,
    launcherUnavailable: null,
    mainPid: null,
    mainPidUnavailable: null,
    exitCode: null,
    signalCode: null,
    exited: false,
    windows: 0,
    closed: false,
    stdoutTail: [],
    stderrTail: [],
    trail: []
  }

  const mark = (kind, detail = '') => {
    state.trail.push({ at: new Date().toISOString(), kind, detail: String(detail).slice(0, 500) })
    if (state.trail.length > RING_LINE_LIMIT) {
      state.trail.shift()
    }
  }

  // Guarded because a disposed ElectronApplication throws Playwright-internal
  // TypeErrors (reading '_object') from process() instead of returning null.
  let launcher = null
  try {
    launcher = app.process()
    state.launcherPid = launcher?.pid ?? null
    mark('launcher-pid', state.launcherPid)
  } catch (error) {
    state.launcherUnavailable = error instanceof Error ? error.message : String(error)
    mark('launcher-pid-unavailable', state.launcherUnavailable)
  }
  if (launcher) {
    launcher.once('exit', (code, signal) => {
      state.exited = true
      state.exitCode = typeof code === 'number' ? code : null
      state.signalCode = typeof signal === 'string' ? signal : null
      mark('launcher-exit', `code=${code} signal=${signal}`)
    })
    attachStreamCapture(launcher.stdout, state.stdoutTail)
    attachStreamCapture(launcher.stderr, state.stderrTail)
  }

  app.on('window', (page) => {
    state.windows += 1
    let url = ''
    try {
      url = page.url()
    } catch {
      /* the page may already be gone */
    }
    mark('window-opened', url)
  })
  app.on('close', (...args) => {
    state.closed = true
    mark(
      'app-close',
      args.filter((value) => typeof value === 'number' || typeof value === 'string').join(' ')
    )
  })

  // Authoritative main pid after packaged launcher re-exec; bounded like
  // resolveElectronMainPid because a wedged connection must not hang the launch.
  let trailTimer = null
  const mainPidReady = (async () => {
    let timeout
    try {
      const pid = await Promise.race([
        app.evaluate(() => process.pid),
        new Promise((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error('main pid resolution timed out')),
            MAIN_PID_RESOLVE_TIMEOUT_MS
          )
          timeout.unref?.()
        })
      ])
      if (Number.isInteger(pid) && pid > 0) {
        state.mainPid = pid
        mark('main-pid', pid)
        return pid
      }
      return null
    } catch (error) {
      state.mainPidUnavailable = error instanceof Error ? error.message : String(error)
      mark('main-pid-unavailable', state.mainPidUnavailable)
      return null
    } finally {
      clearTimeout(timeout)
    }
  })()
  void mainPidReady.then((pid) => {
    if (pid === null || process.platform !== 'win32' || state.exited) {
      return
    }
    let lastAlive = null
    let probing = false
    trailTimer = setInterval(() => {
      if (probing || state.exited) {
        return
      }
      probing = true
      try {
        const alive = isPidAlive(pid)
        if (lastAlive !== null && alive !== lastAlive) {
          mark(
            'main-pid-transition',
            `${pid} ${lastAlive ? 'alive' : 'dead'} -> ${alive ? 'alive' : 'dead'}`
          )
        }
        lastAlive = alive
      } catch (error) {
        mark('main-pid-probe-error', error instanceof Error ? error.message : String(error))
      } finally {
        probing = false
      }
    }, LIVENESS_POLL_MS)
    trailTimer.unref?.()
  })

  return {
    state,
    /** Stop the periodic probes; captured streams keep accumulating harmlessly. */
    stop() {
      if (trailTimer) {
        clearInterval(trailTimer)
        trailTimer = null
      }
    },
    summary() {
      return {
        launcherPid: state.launcherPid,
        launcherUnavailable: state.launcherUnavailable,
        mainPid: state.mainPid,
        mainPidUnavailable: state.mainPidUnavailable,
        exited: state.exited,
        exitCode: state.exitCode,
        signalCode: state.signalCode,
        windows: state.windows,
        closed: state.closed,
        stderrTail: tailText(state.stderrTail),
        stdoutTail: tailText(state.stdoutTail),
        trail: state.trail.slice(-40)
      }
    },
    logSummary() {
      console.log(`[win-update-e2e] ${label}-diag: ${JSON.stringify(this.summary())}`)
    },
    /** Full evidence dump after a launch failure; each probe is independent. */
    async collect({ outDir, sinceMs = Date.now() } = {}) {
      const written = {}
      if (outDir) {
        try {
          mkdirSync(outDir, { recursive: true })
          writeFileSync(
            path.join(outDir, `${label}-launch-evidence.json`),
            JSON.stringify(state, null, 2)
          )
          written.evidence = `${label}-launch-evidence.json`
        } catch (error) {
          console.log(`[win-update-e2e] launch-diag: evidence file failed: ${error.message}`)
        }
      }
      logStreams(state)
      if (process.platform === 'win32') {
        written.orcaCrashEvents = collectOrcaCrashEvents(sinceMs)
        written.crashDumps = collectCrashDumps({ outDir, sinceMs })
      }
      written.appLogs = collectAppLogs({ outDir, userDataDir })
      return written
    }
  }
}

function attachStreamCapture(stream, sink) {
  if (!stream) {
    return
  }
  try {
    stream.setEncoding('utf8')
    stream.on('data', (chunk) => {
      for (const line of String(chunk).split('\n')) {
        const text = line.replace(/\r$/, '')
        if (!text.trim()) {
          continue
        }
        sink.push(text)
        if (sink.length > RING_LINE_LIMIT) {
          sink.shift()
        }
      }
    })
    stream.on('error', () => {
      /* the pipe may close under us once the app exits */
    })
  } catch {
    /* a missing stream must not break the launch */
  }
}

function tailText(ring, limit = STREAM_TAIL_CHARS) {
  const text = ring.join('\n')
  return text.length > limit ? `...${text.slice(-limit)}` : text
}

function logStreams(state) {
  console.log(
    `[win-update-e2e] launch-diag exit: launcherPid=${state.launcherPid} exited=${state.exited} ` +
      `exitCode=${state.exitCode} signal=${state.signalCode} mainPid=${state.mainPid} ` +
      `windows=${state.windows} closed=${state.closed}`
  )
  console.log(`[win-update-e2e] launch-diag trail: ${JSON.stringify(state.trail.slice(-40))}`)
  console.log(
    state.stderrTail.length
      ? `[win-update-e2e] launch-diag app stderr tail:\n${tailText(state.stderrTail)}`
      : '[win-update-e2e] launch-diag app stderr: no output captured'
  )
  if (state.stdoutTail.length) {
    console.log(`[win-update-e2e] launch-diag app stdout tail:\n${tailText(state.stdoutTail)}`)
  }
}

// Application event log errors for OneTox.exe since the launch attempt: faulting
// module and exception code prove a hard crash the app's own logs cannot.
function collectOrcaCrashEvents(sinceMs) {
  const startMs = Math.max(0, Math.floor(sinceMs) - 5000)
  const command = [
    `$start = [System.DateTimeOffset]::FromUnixTimeMilliseconds(${startMs}).LocalDateTime`,
    `$crashProviders = @('Application Error','Windows Error Reporting','.NET Runtime')`,
    `$crashIds = @(1000,1001,1026)`,
    `try {`,
    `  $sourceEvents = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; StartTime=$start } -ErrorAction Stop)`,
    `} catch {`,
    `  if ($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*') { $sourceEvents = @() } else { throw }`,
    `}`,
    `$events = @($sourceEvents |`,
    `  Where-Object {`,
    `    ($crashProviders -contains $_.ProviderName) -and ($crashIds -contains $_.Id) -and`,
    `    ((-not $_.Message) -or ($_.Message -match 'Orca')) })`,
    `$out = @($events | ForEach-Object {`,
    `  $msg = if ($_.Message) { $_.Message.Substring(0, [Math]::Min(800, $_.Message.Length)) } else { '' }`,
    `  [pscustomobject]@{ id = $_.Id; provider = $_.ProviderName; timeCreated = $_.TimeCreated.ToString('o'); message = $msg } })`,
    `ConvertTo-Json -InputObject @{ events = $out } -Depth 4 -Compress`
  ].join('\n')
  try {
    const { stdout, code, stderr, error } = runCommandSync(command, { timeout: 30_000 })
    if (error) {
      throw new Error(`spawn failed: ${error.message}`)
    }
    if (code !== 0) {
      throw new Error(`exit ${code}: ${stderr.trim()}`)
    }
    const parsed = JSON.parse(stdout.trim())
    const events = Array.isArray(parsed?.events) ? parsed.events : []
    if (!events.length) {
      console.log('[win-update-e2e] launch-diag event log: no Orca crash events since launch')
      return { count: 0 }
    }
    console.log(`[win-update-e2e] launch-diag event log: ${events.length} Orca crash event(s)`)
    for (const event of events) {
      console.log(
        `[win-update-e2e] launch-diag event ${event.id} ${event.provider} ${event.timeCreated}:\n${event.message}`
      )
    }
    return { count: events.length, events }
  } catch (caught) {
    console.log(`[win-update-e2e] launch-diag event log scan failed: ${caught.message}`)
    return { error: caught.message }
  }
}

// WER local dumps under %LOCALAPPDATA%\CrashDumps newer than the launch attempt.
function collectCrashDumps({ outDir, sinceMs }) {
  const startMs = Math.max(0, Math.floor(sinceMs) - 5000)
  const command = [
    `$dir = Join-Path $env:LOCALAPPDATA 'CrashDumps'`,
    `if (-not (Test-Path $dir)) { ConvertTo-Json -InputObject @{ dumps = @() } -Compress; exit 0 }`,
    `$start = [System.DateTimeOffset]::FromUnixTimeMilliseconds(${startMs}).LocalDateTime`,
    `$out = @(Get-ChildItem -LiteralPath $dir -Filter '*.dmp' -File -ErrorAction SilentlyContinue |`,
    `  Where-Object { $_.LastWriteTime -ge $start } | Sort-Object LastWriteTime -Descending |`,
    `  Select-Object -First 10 | ForEach-Object {`,
    `    [pscustomobject]@{ name = $_.Name; bytes = $_.Length; fullPath = $_.FullName; written = $_.LastWriteTime.ToString('o') } })`,
    `ConvertTo-Json -InputObject @{ dumps = $out } -Depth 4 -Compress`
  ].join('\n')
  try {
    const { stdout, code, stderr, error } = runCommandSync(command, { timeout: 30_000 })
    if (error) {
      throw new Error(`spawn failed: ${error.message}`)
    }
    if (code !== 0) {
      throw new Error(`exit ${code}: ${stderr.trim()}`)
    }
    const parsed = JSON.parse(stdout.trim())
    const dumps = Array.isArray(parsed?.dumps) ? parsed.dumps : []
    if (!dumps.length) {
      console.log('[win-update-e2e] launch-diag crash dumps: none newer than the launch attempt')
      return { count: 0 }
    }
    console.log(
      `[win-update-e2e] launch-diag crash dumps: ${JSON.stringify(
        dumps.map((dump) => `${dump.name} (${dump.bytes} bytes)`)
      )}`
    )
    if (outDir) {
      const newest = dumps.find((dump) => dump.bytes <= MAX_COPIED_DUMP_BYTES)
      if (newest) {
        const targetDir = path.join(outDir, 'crashdumps')
        mkdirSync(targetDir, { recursive: true })
        cpSync(newest.fullPath, path.join(targetDir, newest.name))
        return { count: dumps.length, copied: newest.name }
      }
    }
    return { count: dumps.length }
  } catch (caught) {
    console.log(`[win-update-e2e] launch-diag crash dump scan failed: ${caught.message}`)
    return { error: caught.message }
  }
}

// The driven profile relocates logs under userData; the default %APPDATA%\Orca
// location is scanned too, because a relocation miss itself is diagnostic.
function collectAppLogs({ outDir, userDataDir }) {
  const roots = [
    { label: 'profile', dir: userDataDir ? path.join(userDataDir, 'logs') : null },
    {
      label: 'default',
      dir: path.join(process.env.APPDATA ?? '', 'Orca', 'logs')
    }
  ]
  const summary = {}
  for (const root of roots) {
    if (!root.dir || !existsSync(root.dir)) {
      summary[root.label] = 'missing'
      console.log(`[win-update-e2e] launch-diag app logs (${root.label}): ${root.dir ?? ''} absent`)
      continue
    }
    let files = []
    try {
      files = readdirSync(root.dir, { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => ({
          name: entry.name,
          bytes: statSync(path.join(root.dir, entry.name)).size
        }))
    } catch (error) {
      summary[root.label] = `unreadable: ${error.message}`
      continue
    }
    console.log(
      `[win-update-e2e] launch-diag app logs (${root.label}): ${JSON.stringify(
        files.map((file) => `${file.name} (${file.bytes} bytes)`)
      )}`
    )
    for (const file of files.slice(0, FILE_TAIL_FILE_LIMIT)) {
      try {
        const text = readTail(path.join(root.dir, file.name))
        console.log(
          `[win-update-e2e] launch-diag ${root.label}/${file.name} tail:\n${text.slice(-FILE_TAIL_CHARS)}`
        )
      } catch (error) {
        console.log(
          `[win-update-e2e] launch-diag ${root.label}/${file.name} unreadable: ${error.message}`
        )
      }
    }
    if (outDir) {
      try {
        const target = path.join(outDir, 'app-logs', root.label)
        mkdirSync(target, { recursive: true })
        let budget = MAX_COPIED_LOG_BYTES
        for (const file of files) {
          if (file.bytes > budget) {
            continue
          }
          budget -= file.bytes
          cpSync(path.join(root.dir, file.name), path.join(target, file.name))
        }
        summary[root.label] = `copied ${files.length} file(s)`
      } catch (error) {
        summary[root.label] = `copy failed: ${error.message}`
      }
    } else {
      summary[root.label] = `${files.length} file(s)`
    }
  }
  if (userDataDir && existsSync(userDataDir)) {
    try {
      const entries = readdirSync(userDataDir).slice(0, 80)
      console.log(`[win-update-e2e] launch-diag userData entries: ${JSON.stringify(entries)}`)
    } catch {
      /* listing the profile is best effort */
    }
  }
  return summary
}

// Bounded tail read: log files may grow, and CI logs only need the recent lines.
function readTail(filePath, limit = FILE_TAIL_CHARS * 4) {
  const descriptor = openSync(filePath, 'r')
  try {
    const size = fstatSync(descriptor).size
    const length = Math.min(size, limit)
    const buffer = Buffer.alloc(length)
    readSync(descriptor, buffer, 0, length, size - length)
    return buffer.toString('utf8')
  } finally {
    closeSync(descriptor)
  }
}
