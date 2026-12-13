import type { Repo } from '../../../shared/repository/repo-types'
import type { RuntimeStore } from '../construction/runtime-store-contract'

/** GitHub upstream/fork probing was removed in the enterprise build. */
export class RuntimeRepositoryForkBackfill {
  constructor(_getStore: () => RuntimeStore | null, _notifyChanged: () => void) {}

  start(): void {}

  run(): Promise<void> {
    return Promise.resolve()
  }

  async enqueue(_repos: readonly Repo[]): Promise<void> {}

  async resolve(_repo: Repo): Promise<boolean> {
    return false
  }
}
