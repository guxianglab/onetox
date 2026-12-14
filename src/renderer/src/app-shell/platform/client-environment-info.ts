import {
  formatClientEnvironmentFooter,
  type ClientEnvironmentInfo
} from '../../../../shared/feedback/client-environment-info'
import { getRendererAppPlatform } from './renderer-app-platform'

export async function resolveClientEnvironmentInfo(): Promise<ClientEnvironmentInfo> {
  const platformInfo = resolvePlatformInfo()
  const appVersion = await resolveAppVersion()
  return {
    appVersion,
    platform: platformInfo?.platform ?? resolveFallbackPlatform(),
    osRelease: platformInfo?.osRelease ?? '',
    arch: platformInfo?.arch ?? '',
    ...(platformInfo?.shell ? { shell: platformInfo.shell } : {})
  }
}

function resolvePlatformInfo(): ReturnType<NonNullable<typeof window.api.platform>['get']> | null {
  try {
    return window.api?.platform?.get?.() ?? null
  } catch {
    return null
  }
}

function resolveFallbackPlatform(): NodeJS.Platform | 'unknown' {
  try {
    return getRendererAppPlatform()
  } catch {
    return 'unknown'
  }
}

export async function resolveClientEnvironmentFooter(
  overrides: { shell?: string } = {}
): Promise<string> {
  return formatClientEnvironmentFooter({ ...(await resolveClientEnvironmentInfo()), ...overrides })
}

async function resolveAppVersion(): Promise<string> {
  // The auto-updater owned the renderer's app-version read; nothing exposes it since it was removed.
  return 'unknown'
}
