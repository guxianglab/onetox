import { spawnProcess } from '@orca/process-host'
import { bundledRipgrepCommand } from './bundled-ripgrep-path'

export type BundledRipgrepSpawnOptions = {
  cwd: string
  env?: NodeJS.ProcessEnv
  uid?: number
  gid?: number
  signal?: AbortSignal
  stdio?: ['ignore', 'pipe', 'pipe']
  /** WSL routing is gone; callers still pass the fields until their shared git options drop them. */
  wslDistro?: string
  wslDistroForOutput?: string
}

/** Centralize bundled rg spawning; bare names let Windows execute binaries from the workspace before PATH. */
export function spawnBundledRipgrep(
  args: string[],
  options: BundledRipgrepSpawnOptions
): ReturnType<typeof spawnProcess> {
  // wslDistro fields are dead options callers still pass; uid/gid were a darwin sandbox drop the
  // Windows-only enterprise desktop never exercises and the process host does not expose.
  const {
    wslDistro: _wslDistro,
    wslDistroForOutput: _wslDistroForOutput,
    uid: _uid,
    gid: _gid,
    ...spec
  } = options
  return spawnProcess({ program: bundledRipgrepCommand(), args, ...spec })
}
