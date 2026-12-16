export type LocalAccountRuntimeTarget = {
  runtime: 'host' | 'wsl'
  wslDistro: string | null
}

/** Local accounts always run on the Windows host; the target keeps its shape for stored usage keys. */
export function resolveLocalAccountRuntimeTarget(
  _settings: unknown,
  _platform: NodeJS.Platform = process.platform
): LocalAccountRuntimeTarget {
  return { runtime: 'host', wslDistro: null }
}

export function resolveLocalAccountUsageTarget(
  settings: unknown,
  platform?: NodeJS.Platform
): LocalAccountRuntimeTarget {
  return resolveLocalAccountRuntimeTarget(settings, platform)
}

export function localAccountRuntimeTargetKey(target: LocalAccountRuntimeTarget): string {
  return target.runtime === 'wsl' ? `wsl:${target.wslDistro?.trim().toLowerCase() ?? ''}` : 'host'
}
