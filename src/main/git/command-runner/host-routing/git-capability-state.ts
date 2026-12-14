import { GitCapabilityCache } from '../../../../shared/git/commands/git-capability-cache'

type LocalGitCapabilityTarget = {
  cwd?: string
  wslDistro?: string
  signal?: AbortSignal
}

const localCapabilityCache = new GitCapabilityCache()

export function getLocalGitCapabilityCache(
  _target: LocalGitCapabilityTarget = {}
): GitCapabilityCache {
  return localCapabilityCache
}

export function withLocalGitCapabilityCacheForExecution<T>(
  target: LocalGitCapabilityTarget,
  run: (capabilities: GitCapabilityCache) => Promise<T>
): Promise<T> {
  try {
    return run(getLocalGitCapabilityCache(target))
  } catch (error) {
    return Promise.reject(error)
  }
}
