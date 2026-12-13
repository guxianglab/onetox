import type { Store } from '../../persistence/loading-store/store'
import type { Repo } from '../../../shared/repository/repo-types'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import { awaitWindowsHostGitEnvironmentReady } from '../../git/command-runner/host-routing/windows-host-git-environment'
import { inspectGitRepoForRegistrationAsync } from '../../git/repositories/discovery/repo-detection'
import { getRepoName } from '../../git/repositories/repository-name'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../shared/execution-host/execution-host'
import { findProjectAtSameRealPath } from '../../workspaces/catalog/project-realpath-identity'
import { matchLinkedWorktreeMainCheckout } from '../../workspaces/catalog/linked-worktree-main-checkout'
import { detectRepoLocalMetadata } from '../../repository-icons/repo-icon-autodetect'
import { prepareLocalWorktreeRootForRepo } from '../../workspaces/creation/worktree-root-preparation'
import { createLocalProjectRecord } from '../../workspaces/catalog/local-project-record'
import { reopenProjectAsFolder } from '../../workspaces/catalog/reopen-project-as-folder'

export async function addLocalRepoFromPath(
  store: Store,
  path: string,
  kind: 'git' | 'folder' = 'git',
  displayName?: string,
  options?: { preserveExistingKind?: boolean }
): Promise<{ repo: Repo; alreadyExisted: boolean } | { error: string }> {
  const repoKind = kind === 'folder' ? 'folder' : 'git'
  if (repoKind === 'git') {
    await awaitWindowsHostGitEnvironmentReady({ cwd: path })
  }
  const gitInfo = repoKind === 'git' ? await inspectGitRepoForRegistrationAsync(path) : null
  if (gitInfo && !gitInfo.isRepo) {
    return {
      error: gitInfo.ownershipError ?? `Not a valid git repository: ${path}`
    }
  }

  const resolvedPath = gitInfo?.rootPath ?? path
  const pathKey = normalizeRuntimePathForComparison(path)
  const reopen = repoKind === 'folder' && !options?.preserveExistingKind
  // Every reuse path proves local ownership the same way: a repo whose only identity is a legacy
  // `ssh:`/`connectionId` pin belongs to an unreachable host, never to this machine, so it is not
  // a local candidate and a same-path local registration creates a fresh local record instead.
  const isLocalCandidate = (repo: Repo): boolean =>
    getRepoExecutionHostId(repo) === LOCAL_EXECUTION_HOST_ID
  const reuse = async (repo: Repo) => ({
    repo: reopen ? await reopenProjectAsFolder(store, repo) : repo,
    alreadyExisted: true
  })
  const existing = store
    .getRepos()
    .find(
      (repo) => isLocalCandidate(repo) && normalizeRuntimePathForComparison(repo.path) === pathKey
    )
  if (existing) {
    return reuse(existing)
  }

  const resolvedPathKey = normalizeRuntimePathForComparison(resolvedPath)
  if (resolvedPathKey !== pathKey) {
    const existingAfterRootResolve = store
      .getRepos()
      .find(
        (repo) =>
          getRepoExecutionHostId(repo) === LOCAL_EXECUTION_HOST_ID &&
          normalizeRuntimePathForComparison(repo.path) === resolvedPathKey
      )
    if (existingAfterRootResolve) {
      return { repo: existingAfterRootResolve, alreadyExisted: true }
    }
  }
  const existingAtRealPath = await findProjectAtSameRealPath(
    store.getRepos().filter((repo) => getRepoExecutionHostId(repo) === LOCAL_EXECUTION_HOST_ID),
    resolvedPath
  )
  if (existingAtRealPath) {
    return reuse(existingAtRealPath)
  }

  const isMainCheckout = matchLinkedWorktreeMainCheckout(gitInfo)
  const trackedMainRepo = store
    .getRepos()
    .find(
      (repo) => getRepoExecutionHostId(repo) === LOCAL_EXECUTION_HOST_ID && isMainCheckout(repo)
    )
  if (trackedMainRepo) {
    return { repo: trackedMainRepo, alreadyExisted: true }
  }

  const detected = await detectRepoLocalMetadata({
    repoPath: resolvedPath,
    kind: repoKind,
    executionHostId: LOCAL_EXECUTION_HOST_ID
  })
  // Another registration can finish while icon discovery is pending.
  const raceWinner = store.getRepos().find((repo) => {
    if (!isLocalCandidate(repo)) {
      return false
    }
    const repoPathKey = normalizeRuntimePathForComparison(repo.path)
    return repoPathKey === pathKey || repoPathKey === resolvedPathKey || isMainCheckout(repo)
  })
  if (raceWinner) {
    return reuse(raceWinner)
  }
  const repo = createLocalProjectRecord({
    path: resolvedPath,
    displayName: displayName?.trim() || getRepoName(resolvedPath),
    kind: repoKind,
    detected
  })

  store.addRepo(repo)
  await prepareLocalWorktreeRootForRepo(store, repo)
  return { repo, alreadyExisted: false }
}
