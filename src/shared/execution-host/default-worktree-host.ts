import {
  canonicalExecutionHostId,
  isOwnedSshTargetId,
  parseRoutableExecutionHostId,
  parseSshExecutionHostTargetId,
  type ExecutionHostId
} from './execution-host'

export type DefaultWorktreeHostSettings = {
  /** Default execution host pre-selected in the New Worktree sheet; null follows the active workspace. */
  defaultWorktreeHostId?: ExecutionHostId | null
}

/** Validated, canonical host ID for the default worktree host preference; null means Automatic. */
export function normalizeDefaultWorktreeHostId(value: unknown): ExecutionHostId | null {
  if (typeof value !== 'string') {
    return null
  }
  if (value.startsWith('ssh:')) {
    // Legacy persisted `ssh:<target>` spelling (the host variant is removed): decode the target
    // and fail closed. An owned plumbing target resets to Automatic exactly as the removed guard
    // did; every other legacy spelling is no longer a representable host, so it is Automatic too.
    const targetId = parseSshExecutionHostTargetId(value)
    if (targetId !== null && isOwnedSshTargetId(targetId)) {
      return null
    }
    return null
  }
  const parsed = parseRoutableExecutionHostId(value)
  if (!parsed) {
    return null
  }
  return canonicalExecutionHostId(parsed.id)
}
