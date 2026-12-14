import type { Repo } from '../../../../../shared/repository/repo-types'

/** Repo fields the settings pane edits; `null` clears a field across the host transport. */
export type RepositoryPaneRepoUpdate = Omit<
  Partial<Repo>,
  'sourceControlAi' | 'externalWorktreeVisibility' | 'workspaceCleanupPolicy' | 'browserProfileId'
> & {
  sourceControlAi?: Repo['sourceControlAi'] | null
  externalWorktreeVisibility?: Repo['externalWorktreeVisibility'] | null
  workspaceCleanupPolicy?: Repo['workspaceCleanupPolicy'] | null
  browserProfileId?: string | null
}
