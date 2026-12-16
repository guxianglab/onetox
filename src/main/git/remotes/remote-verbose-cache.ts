import type { GitAdmissionTier } from '../../../shared/rpc-contract/source-control/git-admission-tier-params'
import { readEffectiveLocalGitConfigSignature } from './effective-git-config-signature'
import { gitExecFileAsync } from '../command-runner/git-exec-file'
import { withRepositoryGitCause } from '../repository-git-cause'
import { runCoalescedProbe, type CoalescedProbes } from './coalesced-probe'
import { REMOTE_URL_PROBE_TIMEOUT_MS } from './remote-git-probe-timeout'
import { isRemoteListingKnownEmpty } from './remote-name-listing'

const SIGNED_REMOTE_VERBOSE_TTL_MS = 5 * 60_000
const REMOTE_VERBOSE_CACHE_MAX_ENTRIES = 512

type CachedRemoteVerbose = {
  stdout: string
  configSignature: string
  expiresAt: number
}

export type RemoteVerboseReadOptions = {
  admissionTier?: GitAdmissionTier
  timeoutMs?: number
  signal?: AbortSignal
  causeFamily?: 'refs' | 'catalog'
}

const remoteVerboseCache = new Map<string, CachedRemoteVerbose>()
const remoteVerboseInFlight: CoalescedProbes<string> = new Map()

/** @internal - exposed for tests only */
export function _resetRemoteVerboseCache(): void {
  remoteVerboseCache.clear()
  remoteVerboseInFlight.clear()
}

function remoteVerboseCacheKey(repoPath: string): string {
  return `local:\0${repoPath}`
}

function pruneRemoteVerboseCache(now: number): void {
  for (const [key, entry] of remoteVerboseCache) {
    if (entry.expiresAt <= now) {
      remoteVerboseCache.delete(key)
    }
  }
  while (remoteVerboseCache.size > REMOTE_VERBOSE_CACHE_MAX_ENTRIES) {
    const oldestKey = remoteVerboseCache.keys().next().value
    if (oldestKey === undefined) {
      return
    }
    remoteVerboseCache.delete(oldestKey)
  }
}

/**
 * Reads `git remote -v` with config-signature caching (5m TTL) and in-flight coalescing across callers.
 */
export async function readCachedRemoteVerbose(
  repoPath: string,
  options: RemoteVerboseReadOptions = {}
): Promise<string> {
  options.signal?.throwIfAborted()
  const configContext = {
    repoPath,
    connectionId: null
  }
  const cacheKey = remoteVerboseCacheKey(repoPath)
  const now = Date.now()
  pruneRemoteVerboseCache(now)
  const configSignatureBefore = await readEffectiveLocalGitConfigSignature(configContext)
  options.signal?.throwIfAborted()
  const cached = remoteVerboseCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    if (configSignatureBefore !== undefined && configSignatureBefore === cached.configSignature) {
      return cached.stdout
    }
    remoteVerboseCache.delete(cacheKey)
  }

  // When a local repo already has a fresh config-signed empty remote listing, skip spawning `remote -v`.
  if (!options.signal) {
    const knownEmpty = await isRemoteListingKnownEmpty(
      repoPath,
      null,
      options.admissionTier ? { admissionTier: options.admissionTier } : {}
    )
    if (knownEmpty) {
      return ''
    }
  }

  const effectiveTimeoutMs = options.timeoutMs ?? REMOTE_URL_PROBE_TIMEOUT_MS
  const runRead = async (): Promise<string> => {
    const { stdout } = await withRepositoryGitCause(
      repoPath,
      options.admissionTier ? { admissionTier: options.admissionTier } : {},
      { family: options.causeFamily ?? 'refs', reason: 'remote-probe', cache: 'miss' },
      () =>
        gitExecFileAsync(['remote', '-v'], {
          cwd: repoPath,
          timeout: effectiveTimeoutMs,
          ...(options.signal ? { signal: options.signal } : {}),
          ...(options.admissionTier ? { admissionTier: options.admissionTier } : {})
        })
    )
    return stdout
  }

  if (options.signal) {
    const stdout = await runRead()
    if (configSignatureBefore !== undefined) {
      const configSignatureAfter = await readEffectiveLocalGitConfigSignature(configContext)
      if (configSignatureAfter === configSignatureBefore) {
        remoteVerboseCache.set(cacheKey, {
          stdout,
          configSignature: configSignatureAfter,
          expiresAt: Date.now() + SIGNED_REMOTE_VERBOSE_TTL_MS
        })
        pruneRemoteVerboseCache(Date.now())
      }
    }
    return stdout
  }

  const inFlightKey = `${cacheKey}\0${configSignatureBefore ?? ''}\0${options.admissionTier ?? ''}\0${effectiveTimeoutMs}`
  return runCoalescedProbe(remoteVerboseInFlight, inFlightKey, async (ownsKey) => {
    const stdout = await runRead()
    if (ownsKey() && configSignatureBefore !== undefined) {
      const configSignatureAfter = await readEffectiveLocalGitConfigSignature(configContext)
      if (configSignatureAfter === configSignatureBefore) {
        const cachedAt = Date.now()
        remoteVerboseCache.set(cacheKey, {
          stdout,
          configSignature: configSignatureAfter,
          expiresAt: cachedAt + SIGNED_REMOTE_VERBOSE_TTL_MS
        })
        pruneRemoteVerboseCache(cachedAt)
      }
    }
    return stdout
  })
}
