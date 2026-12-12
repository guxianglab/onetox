import type { Repo } from '../../../../../../shared/repository/repo-types'

export type RepoAppearanceUpdate = Partial<Pick<Repo, 'repoIcon' | 'badgeColor' | 'upstream'>>

export type RepositoryIconActions = {
  resetToDefault: () => void
}

export function useRepositoryIconActions(
  repo: Repo,
  updateRepo: (repoId: string, updates: RepoAppearanceUpdate) => void
): RepositoryIconActions {
  // The default mark is the project's letters, so resetting just clears the chosen icon.
  const resetToDefault = (): void => {
    updateRepo(repo.id, { repoIcon: null })
  }

  return { resetToDefault }
}
