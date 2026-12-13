import {
  LOCAL_EXECUTION_HOST_ID,
  normalizeHostPart,
  parseSshExecutionHostTargetId,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
import type { Repo } from '../../../shared/repository/repo-types'
import { requireReachableGitRoute } from '../../providers/execution-host-provider-dispatch'
import { SshHostNotServedError } from '../../providers/ssh-host-not-served-error'

/** Only for rows from this process's Store: runtime stamps address files registered here. The
 *  removed `ssh:` spellings no longer parse, so every store row resolves catalog-local; legacy
 *  owners are refused by {@link requireRepoLocalGitRoute}. */
export function getStoredRepoExecutionHostId(
  _repo: Pick<Repo, 'connectionId' | 'executionHostId'>
): ExecutionHostId {
  return LOCAL_EXECUTION_HOST_ID
}

/** Store rows may carry runtime stamps for local files; connectionIds still require SSH. */
export function requireRepoLocalGitRoute(
  repo: Pick<Repo, 'connectionId' | 'executionHostId'>
): ReturnType<typeof requireReachableGitRoute> {
  // Legacy `ssh:` executionHostId rows (the removed host variant) keep failing closed even
  // without a connectionId: naming an unserved host must never route git to this machine.
  const legacySshTargetId = parseSshExecutionHostTargetId(repo.executionHostId)
  if (legacySshTargetId !== null) {
    throw new SshHostNotServedError(legacySshTargetId)
  }
  const route = requireReachableGitRoute(getStoredRepoExecutionHostId(repo))
  const staleConnectionId = normalizeHostPart(repo.connectionId)
  if (staleConnectionId) {
    throw new SshHostNotServedError(staleConnectionId)
  }
  return route
}
