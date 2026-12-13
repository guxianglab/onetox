import { getAppEnvironment } from '../../../../../shared/app-lifecycle/app-environment'

import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../../../../shared/project/groups/project-group-types'
import type { ProjectHostSetup } from '../../../../../shared/project/project-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Store } from '../../../loading-store/store'

export const appUserDataPath = (): string => getAppEnvironment().getPath('userData')

export type CatalogStore = Pick<Store, 'getFolderWorkspaces' | 'getProjectGroups' | 'getRepos'>

/** No source host is hidden behind a migration fence anymore; every catalog row stays visible. */
export function hiddenRetainedSourceTargetIds(
  _getUserDataPath: () => string,
  _targets: readonly unknown[]
): string[] {
  return []
}

/** No source partition is frozen behind a migration fence anymore. */
export function isFrozenOrcadSourceSessionPartition(
  _store: object,
  _hostId: string | null | undefined
): boolean {
  return false
}

export function visibleRepos(store: CatalogStore, _getUserDataPath = appUserDataPath): Repo[] {
  return store.getRepos()
}

export function visibleProjectGroups(
  store: Pick<Store, 'getProjectGroups'>,
  _getUserDataPath = appUserDataPath
): ProjectGroup[] {
  return store.getProjectGroups()
}

export function visibleFolderWorkspaces(
  store: CatalogStore,
  _getUserDataPath = appUserDataPath
): FolderWorkspace[] {
  return store.getFolderWorkspaces()
}

/** One listed folder by id: a keyed read that resolves only this row's host, never the whole catalog's. */
export function visibleFolderWorkspace(
  store: CatalogStore & Pick<Store, 'getFolderWorkspace' | 'getProjectGroup'>,
  folderWorkspaceId: string,
  _getUserDataPath = appUserDataPath
): FolderWorkspace | null {
  return store.getFolderWorkspace(folderWorkspaceId) ?? null
}

export function visibleProjectHostSetups(
  store: CatalogStore & Pick<Store, 'getProjectHostSetups'>,
  _getUserDataPath = appUserDataPath
): ProjectHostSetup[] {
  return store.getProjectHostSetups()
}

/** Compute visible repos, groups and setups; nothing is hidden now that migration sources are gone. */
export function visibleProjectCatalog(
  store: CatalogStore & Pick<Store, 'getProjectHostSetups'>,
  _getUserDataPath = appUserDataPath,
  _precomputedHiddenTargets?: readonly string[]
): { repos: Repo[]; projectGroups: ProjectGroup[]; setups: ProjectHostSetup[] } {
  return {
    repos: store.getRepos(),
    projectGroups: store.getProjectGroups(),
    setups: store.getProjectHostSetups()
  }
}
