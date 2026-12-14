import type { WorkspaceCleanupCandidate } from '../../../../../shared/workspace-cleanup/workspace-cleanup'
import type { WorktreeOperationRouteState } from '@/lib/workspace/ownership/worktree-operation-route'

export type WorkspaceCleanupForgetEligibilityState = WorktreeOperationRouteState & {
  sshTargetLabels: ReadonlyMap<string, string>
}

/** Only desktop-owned, non-hub SSH workspaces supported local metadata forgetting; the `ssh:` execution-host variant is gone, so no candidate forgets locally and every removal deletes normally. */
export function canForgetWorkspaceCleanupCandidateLocally(
  _candidate: Pick<
    WorkspaceCleanupCandidate,
    'worktreeId' | 'blockers' | 'connectionId' | 'executionHostId'
  >,
  _state?: WorkspaceCleanupForgetEligibilityState
): boolean {
  return false
}
