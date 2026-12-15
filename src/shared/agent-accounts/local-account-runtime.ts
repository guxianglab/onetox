import type { GlobalSettings } from '../settings/global-settings-types'
import { normalizeGlobalWindowsRuntimeDefault } from '../execution-host/project-runtime-preference'

export type LocalAccountRuntimeTarget = {
  runtime: 'host' | 'wsl'
  wslDistro: string | null
}

type LocalAccountRuntimeSettings = Pick<
  GlobalSettings,
  'localAccountRuntime' | 'localWindowsRuntimeDefault'
>

/** Resolves the persisted account policy to a concrete target. Local accounts always live on the host now; the global default can still name WSL until the runtime preference retires it. */
export function resolveLocalAccountRuntimeTarget(
  settings: LocalAccountRuntimeSettings,
  platform: NodeJS.Platform = process.platform
): LocalAccountRuntimeTarget {
  if (settings.localAccountRuntime === 'host') {
    return { runtime: 'host', wslDistro: null }
  }

  // 'auto' (or any unset legacy value): follow the global Windows runtime default.
  if (platform !== 'win32') {
    return { runtime: 'host', wslDistro: null }
  }
  const runtimeDefault = normalizeGlobalWindowsRuntimeDefault(settings.localWindowsRuntimeDefault)
  if (runtimeDefault.kind === 'wsl') {
    return { runtime: 'wsl', wslDistro: runtimeDefault.distro }
  }
  return { runtime: 'host', wslDistro: null }
}

/** Usage pollers read the host off Windows, where a synced WSL policy has no distro to reach. */
export function resolveLocalAccountUsageTarget(
  settings: LocalAccountRuntimeSettings,
  platform: NodeJS.Platform = process.platform
): LocalAccountRuntimeTarget {
  return platform === 'win32'
    ? resolveLocalAccountRuntimeTarget(settings, platform)
    : { runtime: 'host', wslDistro: null }
}

export function localAccountRuntimeTargetKey(target: LocalAccountRuntimeTarget): string {
  return target.runtime === 'wsl' ? `wsl:${target.wslDistro?.trim().toLowerCase() ?? ''}` : 'host'
}
