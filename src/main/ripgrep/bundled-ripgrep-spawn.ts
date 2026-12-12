import { spawn } from 'node:child_process'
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
): ReturnType<typeof spawn> {
  const { wslDistro: _wslDistro, wslDistroForOutput: _wslDistroForOutput, ...spawnOptions } =
    options
  const command = bundledRipgrepCommand()
  return spawn(command, args, spawnOptions)
}
