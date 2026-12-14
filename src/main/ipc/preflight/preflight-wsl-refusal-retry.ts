import type { WslDistrosInUse } from './wsl-renderer-reask-deferrals'

export {
  broadcastWhenWslDistroRunning,
  PREFLIGHT_WSL_DISTRO_RUNNING_CHANNEL
} from './wsl-renderer-reask-deferrals'

export function broadcastWhenRefusedWslDistroRuns(
  _error: unknown,
  _options: { key?: string; inUse?: WslDistrosInUse } = {}
): Promise<void> {
  return Promise.resolve()
}

export async function deferRefusedPreflight<T>(run: () => Promise<T>): Promise<T> {
  return run()
}
