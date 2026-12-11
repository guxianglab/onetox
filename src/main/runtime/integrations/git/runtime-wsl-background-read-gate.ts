import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

/**
 * Kept for callers in files this bucket does not own (file-access, git status commands). WSL
 * hosts are deleted, so there is no distro a background read could boot; the gate passes.
 */
export async function assertRuntimeReadWslDistroRunning(
  _target: { worktree: { path: string }; executionHostId: ExecutionHostId },
  _wslDistro?: string | null
): Promise<void> {}
