import type { SpawnOptions } from 'node:child_process'
import { execNativeFileSync } from '@orca/process-host/native-process-spawn'
import { recordSubprocessSpawn } from '../../diagnostics/main-thread-churn-probe'
import { baseGitProcessEnv } from './git-environment/git-process-env'
import { resolveGitCommand } from './host-routing/git-command-resolution'

// Bound synchronous Git: a dead network drive can freeze the main thread.
const GIT_EXEC_SYNC_TIMEOUT_MS = 15_000

type HostGitOnly = true

/** Return trimmed stdout; prefer async execution to avoid blocking main. */
export function gitExecFileSync(
  args: string[],
  options: {
    cwd: string
    /** Every caller is host-only; see the routing guard test. */
    hostGit: HostGitOnly
    encoding?: BufferEncoding
    stdio?: SpawnOptions['stdio']
    timeout?: number
  }
): string {
  const resolved = resolveGitCommand(args, { cwd: options.cwd })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: A BufferEncoding is always supplied, so execFileSync returns text.
  return execNativeFileSync(
    resolved.binary,
    resolved.args,
    {
      cwd: resolved.cwd,
      encoding: options.encoding ?? 'utf-8',
      env: baseGitProcessEnv(),
      stdio: options.stdio ?? ['pipe', 'pipe', 'pipe'],
      timeout: options.timeout ?? GIT_EXEC_SYNC_TIMEOUT_MS,
      windowsHide: true
    },
    recordSubprocessSpawn
  ) as string
}
