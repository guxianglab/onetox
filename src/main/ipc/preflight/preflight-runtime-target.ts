import type { ProjectExecutionRuntimeResolution } from '../../../shared/execution-host/project-execution-runtime'
import type { WslPreflightTarget } from './preflight-wsl-agent-detection'

export type PreflightRuntimeContext = {
  wslDistro?: string | null
  wslDefault?: boolean
  projectRuntime?: ProjectExecutionRuntimeResolution
}

export function getPreflightWslTarget(
  context?: PreflightRuntimeContext,
  platform: string = process.platform
): WslPreflightTarget | null {
  if (platform !== 'win32') {
    return null
  }
  if (context?.projectRuntime) {
    return null
  }
  const distro = context?.wslDistro?.trim()
  if (distro) {
    return { distro }
  }
  return context?.wslDefault ? {} : null
}

/** No workspace picked a runtime, so a CLI runs as a cwd-less call does: native, else the default distro. */
export function isWindowsHostDefault(
  context?: PreflightRuntimeContext,
  platform: string = process.platform
): boolean {
  return (
    platform === 'win32' &&
    !context?.projectRuntime &&
    !context?.wslDistro?.trim() &&
    !context?.wslDefault
  )
}
