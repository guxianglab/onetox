import { commandExecFileAsync } from '../../../main/git/command-runner/process-capture/command-exec-file'
import { wslDistroForCommand } from '../../file-access/wsl-paths'

const SSH_HOSTNAME_CACHE_TTL_MS = 60_000
const SSH_HOSTNAME_FAILURE_CACHE_TTL_MS = 5_000
const SSH_HOSTNAME_CACHE_MAX = 256
const SSH_G_TIMEOUT_MS = 5_000

export type SshConfigResolutionContext = {
  repoPath: string
  connectionId?: string | null
  wslDistro?: string
}

type SshHostnameCacheEntry = {
  hostname: string | null
  resolved: boolean
  expiresAt: number
}

const sshHostnameCache = new Map<string, SshHostnameCacheEntry>()
const sshHostnameInFlight = new Map<string, Promise<SshHostnameCacheEntry>>()

/** @internal - tests only */
export function _resetSshHostnameResolutionCache(): void {
  sshHostnameCache.clear()
  sshHostnameInFlight.clear()
}

function pruneSshHostnameCache(now: number): void {
  for (const [key, entry] of sshHostnameCache) {
    if (entry.expiresAt <= now) {
      sshHostnameCache.delete(key)
    }
  }
  while (sshHostnameCache.size > SSH_HOSTNAME_CACHE_MAX) {
    const oldest = sshHostnameCache.keys().next().value
    if (oldest === undefined) {
      return
    }
    sshHostnameCache.delete(oldest)
  }
}

function sshRuntimeCacheKey(context: SshConfigResolutionContext): string {
  if (context.connectionId) {
    return `ssh:${context.connectionId}`
  }
  const distro = context.wslDistro ?? wslDistroForCommand(context.repoPath)
  return `local:${distro?.toLowerCase() ?? 'host'}`
}

function parseSshGHostname(stdout: string): string | null {
  for (const line of stdout.split(/\r?\n/)) {
    const match = line.match(/^hostname\s+(.+)$/i)
    if (match?.[1].trim()) {
      return match[1].trim()
    }
  }
  return null
}

/** Resolve OpenSSH Host → HostName in the repository runtime. */
export async function resolveSshConfigHostname(
  host: string,
  context: SshConfigResolutionContext = { repoPath: '' }
): Promise<{
  hostname: string | null
  resolved: boolean
}> {
  if (context.connectionId) {
    // Remote runtimes resolve aliases through their own SSH configuration, not the host's.
    return { hostname: null, resolved: false }
  }
  const cacheKey = `${sshRuntimeCacheKey(context)}\0${host}`
  const now = Date.now()
  pruneSshHostnameCache(now)
  const cached = sshHostnameCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return { hostname: cached.hostname, resolved: cached.resolved }
  }
  const inFlight = sshHostnameInFlight.get(cacheKey)
  if (inFlight) {
    const entry = await inFlight
    return { hostname: entry.hostname, resolved: entry.resolved }
  }
  const probe = (async (): Promise<SshHostnameCacheEntry> => {
    let hostname: string | null = null
    try {
      const { stdout } = await commandExecFileAsync('ssh', ['-G', '--', host], {
        cwd: context.repoPath,
        timeout: SSH_G_TIMEOUT_MS,
        ...(context.wslDistro ? { wslDistro: context.wslDistro } : {})
      })
      hostname = parseSshGHostname(stdout)
    } catch {
      hostname = null
    }
    const resolved = hostname != null && hostname.length > 0
    const entry: SshHostnameCacheEntry = {
      hostname: resolved ? hostname : null,
      resolved,
      expiresAt:
        Date.now() + (resolved ? SSH_HOSTNAME_CACHE_TTL_MS : SSH_HOSTNAME_FAILURE_CACHE_TTL_MS)
    }
    sshHostnameCache.set(cacheKey, entry)
    pruneSshHostnameCache(Date.now())
    return entry
  })()
  sshHostnameInFlight.set(cacheKey, probe)
  try {
    const entry = await probe
    return { hostname: entry.hostname, resolved: entry.resolved }
  } finally {
    if (sshHostnameInFlight.get(cacheKey) === probe) {
      sshHostnameInFlight.delete(cacheKey)
    }
  }
}
