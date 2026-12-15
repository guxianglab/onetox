// The intranet self-update source: a plain HTTP directory that holds the installer and the
// electron-updater manifest (latest.yml). The owner (2026-12-14) decided enterprise builds keep
// self-update this way; the public update source stays removed, so nothing here may fall back to
// any public endpoint — with no URL configured, no update request may leave the machine.

export const ENTERPRISE_UPDATE_FEED_URL_ENV = 'ONETOX_UPDATE_FEED_URL'
export const ENTERPRISE_UPDATE_FEED_URL_CONFIG_FIELD = 'updateFeedUrl'

function readRuntimeProcessEnv(): Readonly<Record<string, string | undefined>> | undefined {
  return typeof process !== 'undefined' ? process.env : undefined
}

/** The raw configured value, whitespace-trimmed; null when the variable is absent or blank. */
export function readEnterpriseUpdateFeedEnvValue(
  env: Readonly<Record<string, string | undefined>> | undefined = readRuntimeProcessEnv()
): string | null {
  const raw = env?.[ENTERPRISE_UPDATE_FEED_URL_ENV]?.trim()
  return raw ? raw : null
}

/**
 * The feed URL electron-updater's generic provider may use, or null when unusable. Only
 * http(s) counts: the generic provider speaks plain HTTP(S), so any other scheme would fail
 * deep inside a check instead of at configuration time. Trailing slashes are trimmed so the
 * feed URL always joins with `/${manifestFile}` cleanly.
 */
export function resolveEnterpriseUpdateFeedUrl(
  env: Readonly<Record<string, string | undefined>> | undefined = readRuntimeProcessEnv()
): string | null {
  const raw = readEnterpriseUpdateFeedEnvValue(env)
  if (!raw || !/^https?:\/\//i.test(raw)) {
    return null
  }
  return raw.replace(/\/+$/, '')
}

/** True only when a usable feed URL is configured; the caller may then start update requests. */
export function isEnterpriseUpdateFeedConfigured(
  env: Readonly<Record<string, string | undefined>> | undefined = readRuntimeProcessEnv()
): boolean {
  return resolveEnterpriseUpdateFeedUrl(env) !== null
}
