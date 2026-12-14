import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'

const lastWorktreeRepoIdCache = new WeakMap<
  Readonly<Record<string, readonly Worktree[]>>,
  Map<string, string>
>()

export function hasAnySshRepo(_repos: readonly Repo[]): boolean {
  // The `ssh:` execution-host variant is gone, so no repo is an SSH repo.
  return false
}

/** Preserve last-wins duplicate worktree id semantics across repos without flattening on every save. */
export function getIndexedLastWorktreeRepoId(
  worktreesByRepo: Readonly<Record<string, readonly Worktree[]>>
): ReadonlyMap<string, string> {
  let byId = lastWorktreeRepoIdCache.get(worktreesByRepo)
  if (!byId) {
    byId = new Map()
    for (const worktrees of Object.values(worktreesByRepo)) {
      for (const worktree of worktrees) {
        byId.set(worktree.id, worktree.repoId)
      }
    }
    lastWorktreeRepoIdCache.set(worktreesByRepo, byId)
  }
  return byId
}
