import type { Repo } from '../../../../shared/repository/repo-types'
import type { RegisteredWorktreeRootStore as RootStore } from './registered-worktree-root-store'
import type { RegisteredOwner } from './registered-worktree-root-owner'

/** The owner fields the policy reads; `undefined` means no owner record yet. */
export type RelistCandidate =
  | { dirty: boolean; listed: unknown; recovered: { size: number } }
  | undefined

/** Ensure relists dirty/unlisted owners; explicit rebuild relists all. Recovered roots require fresh listing before retirement. */
export function shouldRelistOwner(owner: RelistCandidate, onlyDirty: boolean): boolean {
  if (!onlyDirty || owner === undefined) {
    return true
  }
  return owner.dirty || owner.listed == null || owner.recovered.size > 0
}

/** Detect registrations whose stored listing still names a WSL distro; relisting refreshes them to host-only roots. */
export function findOwnersListedThroughAnotherGit(
  _store: RootStore,
  _repos: ReadonlyMap<string, Repo>,
  owners: ReadonlyMap<string, RegisteredOwner>
): RegisteredOwner[] {
  const relisted: RegisteredOwner[] = []
  for (const owner of owners.values()) {
    // A legacy registration listing a distro relists so its stored label stops naming a guest.
    if (owner?.listed && owner.listedWslDistro !== undefined) {
      relisted.push(owner)
    }
  }
  return relisted
}
