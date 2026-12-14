import { realpath, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { resolveGitCommonDirectory } from '../../../../shared/git/metadata/git-common-directory'
import { resolveWorktreeHostPath } from '../../../../shared/git/metadata/git-metadata-path'
import { gitRepositoryPathKey } from '../../../../shared/git/metadata/git-repository-path-key'
import type { LocalGitExecOptions } from '../resolution/repo-default-base-ref'
import { resolveGitDir } from '../../source-control/resolve-git-dir'

export type BranchSnapshotIdentity = {
  key: string
  commonDir: string
  gitDir: string
  checkoutKey: string
  cwd: string
  git: LocalGitExecOptions
}

export async function resolveBranchSnapshotIdentity(
  cwd: string,
  git: LocalGitExecOptions
): Promise<BranchSnapshotIdentity | null> {
  let hostRoot = await realpath(resolveWorktreeHostPath(cwd, git) ?? cwd)
  let commonDir = await resolveGitCommonDirectory(hostRoot, git)
  while (!commonDir) {
    const parent = dirname(hostRoot)
    if (parent === hostRoot) {
      return null
    }
    hostRoot = parent
    commonDir = await resolveGitCommonDirectory(parent, git)
  }
  const foundCommonDir = commonDir
  const foundRoot = hostRoot
  const physicalCommonDir = await realpath(foundCommonDir)
  const commonStat = await stat(physicalCommonDir, { bigint: true })
  const checkoutGitDir = await resolveGitDir(foundRoot, git)
  const gitDir = await stat(checkoutGitDir).then(
    (entry) => (entry.isDirectory() ? checkoutGitDir : foundCommonDir),
    () => foundCommonDir
  )
  const physicalGitDir = await realpath(gitDir)
  const checkoutStat = await stat(physicalGitDir, { bigint: true })
  return {
    key: `host\0${gitRepositoryPathKey(physicalCommonDir)}\0${commonStat.dev}:${commonStat.ino}:${commonStat.birthtimeNs}`,
    commonDir: physicalCommonDir,
    gitDir: physicalGitDir,
    checkoutKey: `${gitRepositoryPathKey(physicalGitDir)}\0${checkoutStat.dev}:${checkoutStat.ino}:${checkoutStat.birthtimeNs}`,
    cwd,
    git
  }
}
