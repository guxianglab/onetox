/** Why prune inputs changed; one value per call site at each re-arm source. */
export type LocalWorktreeMetadataPruneBumpReason =
  | 'automation-run-finished'
  | 'automation-deleted'
  | 'ssh-pty-leases-removed'
  | 'session-host-removed'
  | 'session-owner-removed'
  | 'missing-worktree-sessions-pruned'
  | 'worktree-metadata-removed'
  | 'repo-retired'

/** The tracer sink is gone with observability; bump sites keep reporting into nothing. */
export function recordLocalWorktreeMetadataPruneBump(
  _reason: LocalWorktreeMetadataPruneBumpReason,
  _scope: { kind: 'global' } | { kind: 'repos'; repoCount: number }
): void {}
