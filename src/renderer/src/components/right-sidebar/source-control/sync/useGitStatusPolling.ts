import { useAppStore } from '@/store'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { useRepoMap } from '@/store/repos/use-repository-catalog'
import {
  useWorktreeGitStatusObservation,
  SLOW_GIT_POLL_BACKOFF
} from './use-worktree-git-status-observation'
import { useStaleConflictOperationPolling } from './stale-conflict-operation-poll'
export function useGitStatusPolling(options: { enabled?: boolean } = {}): void {
  useWorktreeGitStatusObservation(null, options)
  const enabled = options.enabled ?? true
  const activeWorktreeId = useAppStore((s) => s.activeWorktreeId)
  const allWorktrees = useAllWorktrees()
  const repoMap = useRepoMap()
  const conflictOperationByWorktree = useAppStore((s) => s.gitConflictOperationByWorktree)
  const setConflictOperation = useAppStore((s) => s.setConflictOperation)
  useStaleConflictOperationPolling({
    enabled,
    activeWorktreeId,
    allWorktrees,
    repoMap,
    conflictOperationByWorktree,
    setConflictOperation,
    // SSH connection states are gone, so no remote gates a conflict-operation poll.
    isConnectionReady: () => true,
    slowTaskBackoff: SLOW_GIT_POLL_BACKOFF
  })
}
