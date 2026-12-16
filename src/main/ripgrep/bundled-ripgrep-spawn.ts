import { spawnProcess } from '@orca/process-host'
import { bundledRipgrepCommand } from './bundled-ripgrep-path'

export type BundledRipgrepSpawnOptions = {
  cwd: string
  env?: NodeJS.ProcessEnv
  uid?: number
  gid?: number
  signal?: AbortSignal
  stdio?: ['ignore', 'pipe', 'pipe']
}

/** Centralize bundled rg spawning; bare names let Windows execute binaries from the workspace before PATH. */
export function spawnBundledRipgrep(
  args: string[],
  options: BundledRipgrepSpawnOptions
): ReturnType<typeof spawnProcess> {
  // uid/gid were a darwin sandbox drop the Windows-only enterprise desktop never exercises and
  // the process host does not expose.
  const { uid: _uid, gid: _gid, ...spec } = options
  return spawnProcess({ program: bundledRipgrepCommand(), args, ...spec })
}
