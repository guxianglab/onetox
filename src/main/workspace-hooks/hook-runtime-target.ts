import type { ProjectExecutionRuntimeResolution } from '../../shared/execution-host/project-execution-runtime'

export type HookRuntimeTarget = {
  wslDistro?: string | null
}

export function getHookRuntimeTarget(
  projectRuntime?: ProjectExecutionRuntimeResolution | HookRuntimeTarget
): HookRuntimeTarget | undefined {
  if (!projectRuntime) {
    return undefined
  }

  if ('status' in projectRuntime) {
    return undefined
  }

  return projectRuntime.wslDistro ? { wslDistro: projectRuntime.wslDistro } : undefined
}
