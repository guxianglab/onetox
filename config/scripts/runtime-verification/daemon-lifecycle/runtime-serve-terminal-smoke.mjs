// Boot the built Electron/orcad server, require the ready payload, then shut it down cleanly.
// The old pairing/RPC-driven round trips went with client pairing (removed on purpose); the D7
// packaged E2E covers the terminal path. Boot/port/host.platform can still look alive with a wedged
// main process, so "ready" must be the server's own JSON payload and the exit must be clean.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import process from 'node:process'
import { ORCAD_SERVER_ENTRY_FILENAME } from '../../../../src/shared/remote-runtime/orcad-distribution/orcad-artifacts.ts'
import { packagedNodeRuntimePath } from '../../orcad-distribution/prebuilds/build-orcad-node.mjs'
import { currentTarget } from '../../orcad-distribution/prebuilds/server-build-target.mjs'

const projectDir = resolve(import.meta.dirname, '../../../..')
const serveEntry = join(projectDir, 'out', 'main', 'index.js')
const ORCAD_DIR = join(projectDir, 'out', 'orcad')
const ORCAD_ENTRY = join(ORCAD_DIR, ORCAD_SERVER_ENTRY_FILENAME)
const READY_TIMEOUT_MS = 120_000
const SHUTDOWN_TIMEOUT_MS = 15_000
// Windows keeps files open briefly after process exit; a bounded retry beats a flaky red.
const CLEANUP_RETRY_MS = 500
const CLEANUP_RETRY_LIMIT = 20
// Offset the port when a developer's own `orca serve` is already using it.
const PORT = 6800 + Math.floor(Number(process.env.ORCA_SMOKE_PORT_OFFSET ?? '0'))

function log(message) {
  process.stdout.write(`[serve-terminal-smoke] ${message}\n`)
}

function fail(message) {
  process.stderr.write(`[serve-terminal-smoke] FAIL: ${message}\n`)
  process.exitCode = 1
}

function smokeTarget() {
  // Use CLI flag for package-script portability; inline FOO=bar env syntax fails on Windows.
  const flagIndex = process.argv.indexOf('--target')
  return flagIndex !== -1
    ? process.argv[flagIndex + 1]
    : (process.env.ORCA_SMOKE_TARGET ?? 'electron')
}

function resolveLaunch(userDataDir) {
  const target = smokeTarget()
  if (target === 'orcad') {
    return {
      label: `orcad (${ORCAD_ENTRY})`,
      command: packagedNodeRuntimePath(ORCAD_DIR, currentTarget()),
      args: [ORCAD_ENTRY, '--port', String(PORT), '--json'],
      env: { ORCA_USER_DATA: userDataDir }
    }
  }
  if (target !== 'electron') {
    throw new Error(
      `--target (or ORCA_SMOKE_TARGET) must be 'electron' or 'orcad', got '${target}'`
    )
  }
  const serveArgs = [
    serveEntry,
    '--serve',
    '--serve-port',
    String(PORT),
    '--serve-json',
    `--user-data-dir=${userDataDir}`
  ]
  const override = process.env.ORCA_SMOKE_ELECTRON
  return {
    label: `electron (${serveEntry})`,
    command: override ?? 'npx',
    args: override ? serveArgs : ['electron', ...serveArgs],
    env: { ORCA_DEV_USER_DATA_PATH: userDataDir }
  }
}

function waitForReady(child) {
  return new Promise((resolvePromise, rejectPromise) => {
    let buffered = ''
    let serverErr = ''
    const timer = setTimeout(
      () => rejectPromise(new Error(`no ready payload within ${READY_TIMEOUT_MS}ms`)),
      READY_TIMEOUT_MS
    )
    // Drain stderr to avoid pipe backpressure and retain actionable boot errors.
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      serverErr += chunk
    })
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      buffered += chunk
      for (const line of buffered.split('\n')) {
        if (!line.startsWith('{')) {
          continue
        }
        try {
          const payload = JSON.parse(line)
          if (payload.type === 'orca_server_ready') {
            clearTimeout(timer)
            resolvePromise(payload)
            return
          }
        } catch {
          // Partial line; wait for the rest.
        }
      }
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      rejectPromise(
        new Error(
          `server exited with ${code} before signalling ready${
            serverErr.trim() ? `:\n${serverErr.trim()}` : ' (no stderr)'
          }`
        )
      )
    })
  })
}

/** rmSync that rides out the post-exit window where Windows still holds files open. */
async function removeTreeWithRetry(path) {
  for (let attempt = 0; ; attempt++) {
    try {
      rmSync(path, { recursive: true, force: true })
      return
    } catch (error) {
      const code = error?.code
      const retriable = code === 'EBUSY' || code === 'EPERM' || code === 'ENOTEMPTY'
      if (!retriable || attempt >= CLEANUP_RETRY_LIMIT) {
        throw error
      }
      const waited = new Promise((r) => setTimeout(r, CLEANUP_RETRY_MS))
      process.stdout.write(
        `[serve-terminal-smoke] cleanup retry ${attempt + 1}/${CLEANUP_RETRY_LIMIT} (${code})\n`
      )
      await waited
    }
  }
}

async function main() {
  const userDataDir = mkdtempSync(join(tmpdir(), 'orca-serve-smoke-'))
  const launch = resolveLaunch(userDataDir)
  log(`booting ${launch.label} on port ${PORT} with userData ${userDataDir}`)

  const child = spawn(launch.command, launch.args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...launch.env }
  })

  try {
    const ready = await waitForReady(child)
    log(`ready: ${ready.advertisedEndpoint}`)
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error))
  }
  // Guard already-exited server or waiting for another exit stacks bogus shutdown error over boot failure.
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM')
    const exited = await Promise.race([
      new Promise((r) => child.on('exit', () => r(true))),
      // Unref losing timeout so it bounds wait without keeping process alive after race settles.
      new Promise((r) => setTimeout(() => r(false), SHUTDOWN_TIMEOUT_MS).unref())
    ])
    if (!exited) {
      child.kill('SIGKILL')
      fail(`server did not exit within ${SHUTDOWN_TIMEOUT_MS}ms of SIGTERM`)
    }
  }
  try {
    await removeTreeWithRetry(userDataDir)
  } catch (error) {
    fail(`could not remove userData ${userDataDir}: ${error?.message ?? String(error)}`)
  }

  if (!process.exitCode) {
    log('PASS')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main()
}
