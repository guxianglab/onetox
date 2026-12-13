export const PREFLIGHT_WSL_DISTRO_RUNNING_CHANNEL = 'preflight:wslDistroRunning'
export const RENDERER_REASK_DEFERRAL_PREFIX = 'renderer-reask:'
export const RENDERER_REASK_POLL_LIFETIME_MS = 30 * 60_000

/** Lower-cased distros something could still show a re-read for; null when that is unknown. */
export type WslDistrosInUse = () => ReadonlySet<string> | null

export async function pruneUnwantedReasks(): Promise<void> {}

export function broadcastWhenWslDistroRunning(
  _distro: string,
  _key: string,
  _options: { inUse?: WslDistrosInUse } = {}
): void {}

export async function broadcastWhenRegisteredWslDistroRuns(
  _distro: string,
  _key: string,
  _options: { inUse?: WslDistrosInUse } = {}
): Promise<void> {}

export function resetRendererReasksForTests(): void {}
