import type { GitAdmissionTier } from '../../../shared/rpc-contract/source-control/git-admission-tier-params'

export type GitRuntimeOptions = {
  signal?: AbortSignal
  admissionTier?: GitAdmissionTier
  observeChildTermination?: (terminated: Promise<void>, writes: boolean) => void
}

export function gitOptionsForWorktree(
  cwd: string,
  options: GitRuntimeOptions = {}
): GitRuntimeOptions & { cwd: string } {
  return {
    cwd,
    ...(options.signal ? { signal: options.signal } : {}),
    ...(options.admissionTier ? { admissionTier: options.admissionTier } : {}),
    ...(options.observeChildTermination
      ? { observeChildTermination: options.observeChildTermination }
      : {})
  }
}
