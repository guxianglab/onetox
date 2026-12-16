import type { GitAdmissionTier } from '../../shared/rpc-contract/source-control/git-admission-tier-params'

export type HostedReviewLocalGitOptions = {
  admissionTier?: GitAdmissionTier
}

export type HostedReviewExecutionOptions = {
  localGitExecOptions?: HostedReviewLocalGitOptions
  /** Configured OneTox shared links are clean only when untracked real symlinks, never user files. */
  sharedLinkPaths?: readonly string[]
}

export function getHostedReviewLocalGitOptions(
  options: HostedReviewExecutionOptions = {}
): HostedReviewLocalGitOptions {
  const admissionTier = options.localGitExecOptions?.admissionTier
  return admissionTier ? { admissionTier } : {}
}

export function hasHostedReviewLocalGitOptions(
  options: HostedReviewExecutionOptions = {}
): boolean {
  return Object.keys(getHostedReviewLocalGitOptions(options)).length > 0
}
