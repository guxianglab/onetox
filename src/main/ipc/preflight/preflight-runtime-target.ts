import type { ProjectExecutionRuntimeResolution } from '../../../shared/execution-host/project-execution-runtime'

export type PreflightRuntimeContext = {
  projectRuntime?: ProjectExecutionRuntimeResolution
}

/** No workspace picked a runtime, so a CLI runs as a cwd-less call does: native on this host. */
export function isWindowsHostDefault(
  context?: PreflightRuntimeContext,
  platform: string = process.platform
): boolean {
  return platform === 'win32' && !context?.projectRuntime
}
