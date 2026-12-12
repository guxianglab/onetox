// Runtime preflight must stay independent of ipcMain registration.
import type {
  PathSource,
  ShellHydrationFailureReason
} from '../../shared/shell/launch/shell-path-hydration-types'
import {
  hydrateShellPath,
  mergePathSegments
} from '../startup/shell-environment/hydrate-shell-path'
import { getGiteaAuthStatus } from '../gitea/client'
import { _resetKnownHostsCache } from '../gitlab/projects/gitlab-known-host-probe'
import type { PreflightRuntimeContext } from '../ipc/preflight/preflight-runtime-target'
import { isGhAuthenticated, isGlabAuthenticated } from './hosted-cli-auth-probe'

export type { PreflightRuntimeContext }
import { refreshAgentCommandSearchPath } from '../ipc/command-path/agent-detection-shell-path'
import { isCliSelectionStale } from '../ipc/command-path/command-path-resolver'
import {
  findRunnableLocalCommand,
  isCommandAvailable
} from '../ipc/preflight/preflight-command-exec'
import {
  detectInstalledAgents,
  type InstalledAgentDetectionOptions
} from './installed-agent-detection'
export { detectAgentCommandsOnHost } from './agent-command-detection'
export {
  detectInstalledAgents,
  detectInstalledAgentsWithShellPathHydration
} from './installed-agent-detection'

type ProviderCliStatus = { installed: boolean; authenticated: boolean }

export type PreflightStatus = {
  git: { installed: boolean }
  gh: ProviderCliStatus
  // Optional for older git/gh-only clients; GitLab consumers gate on authenticated.
  glab?: ProviderCliStatus
  gitea?: {
    configured: boolean
    authenticated: boolean
    account: string | null
    baseUrl: string | null
    baseUrlFromEnv?: boolean
    tokenConfigured: boolean
  }
}

export { detectRemoteWindowsTerminalCapabilities }
export type { RemoteWindowsTerminalCapabilities }

const LOCAL_UNREADY_PREFLIGHT_TTL_MS = 30_000
let cachedLocal: { result: PreflightStatus; expiresAt: number } | null = null
// Statuses whose native probe found no glab at all, as opposed to one that failed to run.
const nativeGlabAbsent = new WeakSet<PreflightStatus>()
const preflightInFlight = new Map<string, Promise<PreflightStatus>>()

// Per-key generations and reset epochs prevent older probes repopulating refreshed/cleared caches.
const latestPreflightRun = new Map<string, number>()
let preflightRunCounter = 0
let preflightCacheEpoch = 0

const LOCAL_PREFLIGHT_CACHE_KEY = 'local'

/** @internal - tests need a clean preflight cache between cases. */
export function _resetPreflightCache(): void {
  cachedLocal = null
  _resetKnownHostsCache()
  preflightInFlight.clear()
  latestPreflightRun.clear()
  // In-flight probes must not repopulate the cleared cache.
  preflightCacheEpoch += 1
}

/** A CLI verdict and, on the local path, the exact copy that produced it. */
type CommandRuntime = {
  installed: boolean
  binary?: string
  absent?: boolean
}

async function detectCommandRuntime(
  command: 'git' | 'gh' | 'glab'
): Promise<CommandRuntime> {
  // Pin auth to the copy that passed --version, so PATH cannot select the dead shim again.
  const probe = await findRunnableLocalCommand(command, { terminationBarrier: command !== 'git' })
  return probe.status === 'available'
    ? { installed: true, binary: probe.binary }
    : { installed: false, absent: probe.status === 'absent' }
}

export type RefreshAgentsResult = {
  agents: string[]
  addedPathSegments: string[]
  /** False means detection used existing PATH after shell failure. */
  shellHydrationOk: boolean
  /** Distinguish shell-hydrated PATH from the packaged seed for missing-agent triage. */
  pathSource: PathSource
  pathFailureReason: ShellHydrationFailureReason
}

/** Refresh login-shell PATH so newly installed CLIs appear without restarting Orca. */
export async function refreshShellPathAndDetectAgents(
  options?: InstalledAgentDetectionOptions
): Promise<RefreshAgentsResult> {
  const hydration = await hydrateShellPath({ force: true })
  const added = hydration.ok ? mergePathSegments(hydration.segments) : []
  const agents = await detectInstalledAgents(undefined, options)
  return {
    agents,
    addedPathSegments: added,
    shellHydrationOk: hydration.ok,
    pathSource: hydration.ok ? 'shell_hydrate' : 'sync_seed_only',
    pathFailureReason: hydration.failureReason
  }
}

async function readProviderCliStatus(
  command: 'gh' | 'glab',
  isAuthenticated: (probe: CommandRuntime) => Promise<boolean>,
  previous: ProviderCliStatus | undefined
): Promise<{ status: ProviderCliStatus; absent?: boolean }> {
  // A refreshed PATH can invalidate the selected executable for a signed-in CLI.
  if (previous?.authenticated && (process.platform === 'win32' || !isCliSelectionStale(command))) {
    return { status: previous }
  }
  const probe = await detectCommandRuntime(command)
  return {
    status: {
      installed: probe.installed,
      authenticated: probe.installed && (await isAuthenticated(probe))
    },
    absent: probe.absent
  }
}

export async function runPreflightCheck(force = false): Promise<PreflightStatus> {
  const status = await readPreflightStatus(force)
  return status
}

async function readPreflightStatus(force: boolean): Promise<PreflightStatus> {
  if (!force) {
    if (cachedLocal && cachedLocal.expiresAt > Date.now()) {
      return cachedLocal.result
    }
    const inFlight = preflightInFlight.get(LOCAL_PREFLIGHT_CACHE_KEY)
    if (inFlight) {
      return inFlight
    }
  }

  const runId = ++preflightRunCounter
  const epochAtStart = preflightCacheEpoch
  latestPreflightRun.set(LOCAL_PREFLIGHT_CACHE_KEY, runId)

  const previousLocalStatus = !force ? cachedLocal?.result : undefined
  const run = executePreflightCheck(force, previousLocalStatus)
  preflightInFlight.set(LOCAL_PREFLIGHT_CACHE_KEY, run)
  try {
    const result = await run
    // Superseded/reset probes may answer their caller but cannot populate the cache.
    const isCurrent =
      latestPreflightRun.get(LOCAL_PREFLIGHT_CACHE_KEY) === runId &&
      epochAtStart === preflightCacheEpoch
    if (isCurrent) {
      // Installation and sign-in can change outside Orca while the host stays up.
      cachedLocal = {
        result,
        expiresAt:
          result.gh.authenticated && result.glab?.authenticated
            ? Infinity
            : Date.now() + LOCAL_UNREADY_PREFLIGHT_TTL_MS
      }
    }
    return result
  } finally {
    // A newer forced probe must remain joinable after this older probe settles.
    if (preflightInFlight.get(LOCAL_PREFLIGHT_CACHE_KEY) === run) {
      preflightInFlight.delete(LOCAL_PREFLIGHT_CACHE_KEY)
    }
  }
}

async function executePreflightCheck(
  force: boolean,
  previousLocalStatus: PreflightStatus | undefined
): Promise<PreflightStatus> {
  // A CLI installer may have added its directory to the PATH since the last probe.
  const retryUnavailableCli =
    previousLocalStatus?.gh.installed === false || previousLocalStatus?.glab?.installed === false
  await refreshAgentCommandSearchPath(force || (retryUnavailableCli && 'if-idle'), undefined)

  if (force) {
    // Refresh GitLab host discovery too, or self-hosted login stays invisible until relaunch.
    _resetKnownHostsCache()
  }

  const previousGhAuthenticated = cachedLocal?.result.gh.authenticated

  // Preserve unrelated integration results on an automatic retry.
  const [git, gh, glab, gitea] = await Promise.all([
    previousLocalStatus?.git ?? detectCommandRuntime('git'),
    readProviderCliStatus(
      'gh',
      (probe) => isGhAuthenticated(probe, previousGhAuthenticated),
      previousLocalStatus?.gh
    ),
    readProviderCliStatus('glab', isGlabAuthenticated, previousLocalStatus?.glab),
    previousLocalStatus ? previousLocalStatus.gitea : getGiteaAuthStatus()
  ])

  const status = {
    git: { installed: git.installed },
    gh: gh.status,
    glab: glab.status,
    gitea
  }
  if (glab.absent) {
    nativeGlabAbsent.add(status)
  }
  return status
}
