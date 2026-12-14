// The newest release of each agent CLI users install themselves, looked up at most hourly.

import { getMainHttpClient } from '../network/http-client'
import { overlayEnvironmentVariables } from '../../shared/shell/launch/environment-overlay'

export type AgentCliReleaseSource = { kind: 'npm'; package: string }

const REFRESH_MS = 60 * 60_000
/** No single release lookup waits longer than this, so a version check always settles. */
export const RELEASE_LOOKUP_TIMEOUT_MS = 10_000
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/

/** Asks at most hourly with one request in flight; a failure waits out the hour on the last answer. */
function hourly<T>(name: string, fetchValue: () => Promise<T>): () => Promise<T | null> {
  let last: { value: T | null; at: number } | null = null
  let lookup: Promise<void> | null = null
  return async () => {
    if (!last || Date.now() - last.at >= REFRESH_MS) {
      lookup ??= fetchValue()
        .then((value) => {
          last = { value, at: Date.now() }
        })
        .catch((error: unknown) => {
          // Waits out the hour too, so an offline host isn't asked again on every chat start.
          last = { value: last?.value ?? null, at: Date.now() }
          console.warn(`[agent-cli-update] ${name} release lookup failed:`, error)
        })
        .finally(() => {
          lookup = null
        })
      await lookup
    }
    return last?.value ?? null
  }
}

const versionLookups = new Map<string, () => Promise<string | null>>()

function lookUpVersion(key: string, fetchVersion: () => Promise<string>): Promise<string | null> {
  let lookup = versionLookups.get(key)
  if (!lookup) {
    lookup = hourly(key, fetchVersion)
    versionLookups.set(key, lookup)
  }
  return lookup()
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await getMainHttpClient().fetch(url, {
    signal: AbortSignal.timeout(RELEASE_LOOKUP_TIMEOUT_MS)
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    throw new Error(`${url} answered ${response.status}`)
  }
  return response.json()
}

// Enterprise hard-slim build: release lookups never reach the public npm registry by default.
// A deployment that wants version checks points ONETOX_NPM_REGISTRY_BASE_URL at its own npm
// mirror; without it, `latestAgentCliRelease` answers null (nothing newer is known) and no
// request is issued.
function npmRegistryBaseUrl(): string {
  return (process.env.ONETOX_NPM_REGISTRY_BASE_URL?.trim() ?? '').replace(/\/+$/, '')
}

/** An updater child's environment with the configured npm mirror overlaid, so an npm-based
 *  self-update downloads from the same intranet registry the version check read. On Windows
 *  the overlay replaces every case spelling of the registry variable, so an inherited public
 *  alias cannot mask the mirror in the child. Without a mirror the environment passes through. */
export function npmMirrorRegistryEnv(
  base: Readonly<Record<string, string>>,
  platform: NodeJS.Platform = process.platform
): Record<string, string> {
  const mirror = npmRegistryBaseUrl()
  if (!mirror) {
    return { ...base }
  }
  return overlayEnvironmentVariables(base, { npm_config_registry: mirror }, platform)
}

async function npmDistTagVersion(pkg: string, tag = 'latest'): Promise<string> {
  const base = npmRegistryBaseUrl()
  if (!base) {
    throw new Error('no npm registry configured (ONETOX_NPM_REGISTRY_BASE_URL)')
  }
  const url = `${base}/${pkg.replace('/', '%2f')}/${tag}`
  const body: unknown = await fetchJson(url)
  const version =
    typeof body === 'object' && body !== null && 'version' in body ? body.version : undefined
  if (typeof version !== 'string' || !VERSION.test(version)) {
    throw new Error(`${url} answered an unexpected version shape`)
  }
  return version
}

export async function latestAgentCliRelease(source: AgentCliReleaseSource): Promise<string | null> {
  if (!npmRegistryBaseUrl()) {
    return null
  }
  return lookUpVersion(`npm ${source.package}`, () => npmDistTagVersion(source.package))
}
