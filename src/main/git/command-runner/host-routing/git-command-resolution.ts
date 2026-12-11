import { resolveWindowsPathExecutable } from '@orca/process-host/windows-path-executable'
import { withWindowsLongPathGitArgs } from '../../../../shared/git/compatibility/windows-long-path-git-args'
import { withFetchSkipAutoMaintenanceArgs } from '../../../../shared/git/fetch/git-fetch-auto-maintenance'
import type { GitExecOptions } from '../git-exec-options'

function spawnGitArgs(args: string[], options: GitExecOptions): string[] {
  return options.timeout !== undefined || options.signal !== undefined
    ? withFetchSkipAutoMaintenanceArgs(args)
    : args
}

/** A resolved local Git command: the host's Git, never a guest shell. */
export type ResolvedCommand = {
  readonly binary: string
  readonly args: string[]
  readonly cwd: string
}

export function resolveGitCommand(args: string[], options: GitExecOptions): ResolvedCommand {
  return {
    binary: process.platform === 'win32' ? resolveWindowsPathExecutable('git', options.env) : 'git',
    args: withWindowsLongPathGitArgs(spawnGitArgs(args, options)),
    cwd: options.cwd
  }
}

/** Quiet exit 1 is Git control flow; launch errors carry diagnostics and are real failures. */
export function isQuietGitControlFlowExit(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }
  const record = error as Record<string, unknown>
  if (record.code !== 1) {
    return false
  }
  const stderr = record.stderr
  return stderr !== undefined && stderr !== null && String(stderr).trim().length === 0
}
