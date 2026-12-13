import type { SshRepoReadoption } from '../../../../shared/remote-runtime/ssh/ssh-types'

/**
 * Rows no longer carry `ssh:` host ids — load-time normalization strips them and no write path
 * recreates them — so a legacy target rename can never match a row. Kept as a no-op for the
 * catalog merge caller; the readoption events still drive launch-draft continuity elsewhere.
 */
export function reconcileReadoptedSshWorktreesByRepo<T extends { id: string; hostId?: string }>(
  rowsByRepo: Readonly<Record<string, readonly T[]>>,
  _readoptions: readonly SshRepoReadoption[]
): Record<string, T[]> {
  return rowsByRepo as Record<string, T[]>
}
