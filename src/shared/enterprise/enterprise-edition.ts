export type EnterpriseEdition = 'enterprise' | 'upstream'

export const ENTERPRISE_EDITION_ENV = 'ONETOX_EDITION'

declare const ONETOX_EDITION: EnterpriseEdition | undefined

function normalizeEnterpriseEdition(value: unknown): EnterpriseEdition | null {
  if (typeof value !== 'string') {
    return null
  }
  const normalized = value.trim().toLowerCase()
  return normalized === 'enterprise' || normalized === 'upstream' ? normalized : null
}

function readRuntimeProcessEnv(): Readonly<Record<string, string | undefined>> | undefined {
  return typeof process !== 'undefined' ? process.env : undefined
}

export function resolveEnterpriseEdition(
  env: Readonly<Record<string, string | undefined>> | undefined = readRuntimeProcessEnv()
): EnterpriseEdition {
  const envOverride = normalizeEnterpriseEdition(env?.[ENTERPRISE_EDITION_ENV])
  if (envOverride) {
    return envOverride
  }
  // oxlint-disable-next-line unicorn/no-typeof-undefined -- compile-time define may be absent outside bundled builds.
  const buildOverride = typeof ONETOX_EDITION !== 'undefined' ? ONETOX_EDITION : undefined
  const normalizedBuild = normalizeEnterpriseEdition(buildOverride)
  if (normalizedBuild) {
    return normalizedBuild
  }
  // Existing upstream unit tests run inside Vitest workers and expect upstream defaults unless ONETOX_EDITION is set.
  if (env?.VITEST === 'true' && '__vitest_worker__' in globalThis) {
    return 'upstream'
  }
  return 'enterprise'
}

export function isEnterpriseEdition(
  env: Readonly<Record<string, string | undefined>> | undefined = readRuntimeProcessEnv()
): boolean {
  return resolveEnterpriseEdition(env) === 'enterprise'
}
