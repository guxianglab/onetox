import type { WorktreeOperationRoute } from '@/lib/workspace/ownership/worktree-operation-route'

/** Choose normal deletion or forget-only from the route a removal would take. */
export type SshWorkspaceForgetResolution =
  | { kind: 'not-ssh' }
  // A saved target whose workspace this client can only forget.
  | { kind: 'saved'; targetId: string }
  // Removed targets keep only their local records.
  | { kind: 'ghost'; targetId: string }

export function resolveSshWorkspaceForget(_args: {
  route: WorktreeOperationRoute | null
  // Keys are configured SSH target ids (targets that still exist in settings).
  sshTargetLabels: ReadonlyMap<string, string>
}): SshWorkspaceForgetResolution {
  // An OneTox server deletes the SSH workspaces it serves, and this app's main serves no ssh:
  // host anymore, so every route here is a normal deletion.
  return { kind: 'not-ssh' }
}
