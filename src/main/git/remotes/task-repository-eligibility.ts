import { parseGitRemoteVerboseOutput } from '../../../shared/git/remotes/git-remote-identity'
import { parseRemoteIdentity } from '../../../shared/git/remotes/remote-identity-parsing'
import { isDefaultGitHubHost } from '../../../shared/git/remotes/repository-identity-key'
import { readCachedRemoteVerbose } from './remote-verbose-cache'
import type { RemoteRefLocalGitOptions } from './remote-ref-probe-cache'

/** Call only after the requested provider found no usable source; unknown is never exclusion evidence. */
export async function isTaskRepositoryIneligible(
  repoPath: string,
  _provider: 'gitlab',
  connectionId?: string | null,
  localGitOptions: RemoteRefLocalGitOptions = {}
): Promise<boolean> {
  if (connectionId) {
    return false
  }
  try {
    // Config-signed complete `remote -v` output covers upstream and extra remotes while avoiding repeated spawns.
    const stdout = await readCachedRemoteVerbose(repoPath, {
      ...(localGitOptions.wslDistro ? { wslDistro: localGitOptions.wslDistro } : {}),
      ...(localGitOptions.admissionTier ? { admissionTier: localGitOptions.admissionTier } : {})
    })
    const remotes = parseGitRemoteVerboseOutput(stdout)
    if (remotes.length === 0) {
      return false
    }
    // Ineligible only when every remote is a github.com identity; anything else stays a GitLab candidate.
    for (const { url } of remotes) {
      const identity = parseRemoteIdentity(url)
      if (!identity || !isDefaultGitHubHost(identity.host)) {
        return false
      }
    }
    return true
  } catch {
    return false
  }
}
