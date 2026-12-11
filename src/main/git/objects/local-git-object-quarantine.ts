import type { GitAdmissionTier } from '../../../shared/rpc-contract/source-control/git-admission-tier-params'
import {
  createGitObjectQuarantine,
  inheritedObjectStore,
  pathApiForGitPath,
  type GitObjectsDirectory,
  type ObserveQuarantinedTermination
} from '../../../shared/git/objects/git-object-quarantine'
import { offlineGitEnv } from '../command-runner/git-environment/git-process-env'
import { readRepoCommonDirFromGit } from '../worktrees/catalog/worktree-list-reader'

export type LocalGitObjectQuarantine = {
  /** `env` is a full, offline process env for `gitExecFileAsync`, quarantined when bookkeeping succeeds.
   * Pass `observeTermination` as `observeChildTermination` so a killed command's scratch store outlives its tree. */
  run: <T>(
    command: (
      env: NodeJS.ProcessEnv,
      observeTermination: ObserveQuarantinedTermination
    ) => Promise<T>
  ) => Promise<T>
}

/** `objects/` in Git's spelling. */
export async function localGitObjectsDirectory(
  commonDir: string
): Promise<GitObjectsDirectory> {
  return {
    hostPath: pathApiForGitPath(commonDir).join(commonDir, 'objects'),
    gitPath: pathApiForGitPath(commonDir).join(commonDir, 'objects')
  }
}

/** The object-store variables local Git would inherit, or undefined when they cannot be mirrored. */
export function inheritedLocalObjectStore(
  env: NodeJS.ProcessEnv = process.env
): Pick<GitObjectsDirectory, 'inheritedAlternates'> | undefined {
  return inheritedObjectStore(env)
}

/** Scratch object store for throwaway Git writes on the local host. */
export function createLocalGitObjectQuarantine(
  repoPath: string,
  options: {
    wslDistro?: string
    signal?: AbortSignal
    admissionTier?: GitAdmissionTier
    spawnOnWorkerThread?: boolean
  } = {},
  platform: NodeJS.Platform = process.platform
): LocalGitObjectQuarantine {
  // Why: only native POSIX owned groups prove the whole tree exited; Windows termination can
  // settle on the root alone, so there a killed command's scratch store stays for Git's gc.
  const treeTerminationProven = platform !== 'win32'
  const quarantine = createGitObjectQuarantine(async () => {
    const inherited = inheritedLocalObjectStore()
    if (!inherited) {
      return undefined
    }
    const commonDir = await readRepoCommonDirFromGit(repoPath, {
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.spawnOnWorkerThread ? { spawnOnWorkerThread: true } : {}),
      ...(options.admissionTier ? { admissionTier: options.admissionTier } : {})
    })
    if (!commonDir) {
      return undefined
    }
    return {
      ...(await localGitObjectsDirectory(commonDir)),
      ...inherited
    }
  })
  return {
    run: (command) =>
      // Why offline: a lazy fetch inherits the alternate store and scans its refs, and a ref to a
      // missing object makes each fetch start another.
      quarantine.run((env, observeTermination) =>
        command(
          offlineGitEnv(env ? { ...process.env, ...env } : process.env),
          treeTerminationProven ? observeTermination : () => {}
        )
      )
  }
}
