import type { MobileProjectSectionCatalog } from '../../../../shared/sidebar-list/catalog/mobile-project-sections-contract'
import type { PersistedUIState } from '../../../../shared/orca-profiles/persisted-ui-state-types'
import {
  buildSidebarProjectCatalog,
  type PairedServerCatalog
} from '../../../../shared/sidebar-list/catalog/sidebar-project-catalog'
import { savedWorkspaceCatalog } from '../../../persistence/profile-save-domains'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import {
  runtimeVisibleProjectCatalog
} from '../../workspaces/catalog/runtime-visible-catalog'

export type SidebarProjectCatalogStore = Pick<
  RuntimeStore,
  'getRepos' | 'getProjectGroups' | 'getFolderWorkspaces' | 'getProjectHostSetups'
> &
  Partial<Pick<RuntimeStore, 'getProjects' | 'onStateWritten' | 'onUIChanged'>> & {
    getUI?: () => Pick<PersistedUIState, 'manualRepoOrder' | 'projectOrderBy'>
  }

type OwnCatalogCacheEntry = {
  revision: number
  cachedRevision: number
  servers: readonly PairedServerCatalog[]
  catalog: MobileProjectSectionCatalog | null
}

const EMPTY_SERVERS: readonly PairedServerCatalog[] = []
const ownCatalogCache = new WeakMap<SidebarProjectCatalogStore, OwnCatalogCacheEntry>()

/** This host's store as clients may list it, with its paired servers' catalogs. */
export function readSidebarProjectCatalog(
  store: SidebarProjectCatalogStore,
  servers: readonly PairedServerCatalog[]
): MobileProjectSectionCatalog {
  const { repos, projectGroups, setups } = runtimeVisibleProjectCatalog(store)
  return buildSidebarProjectCatalog(
    {
      repos,
      projectGroups,
      projects: store.getProjects?.() ?? [],
      setups
    },
    servers,
    store.getUI?.()
  )
}

/** Own-host catalog cached across polls/clients until catalog, UI, or retained-source visibility changes. */
export function readOwnSidebarProjectCatalog(
  store: SidebarProjectCatalogStore
): MobileProjectSectionCatalog {
  return readCachedSidebarProjectCatalog(store, EMPTY_SERVERS)
}

/** Host + paired-server catalog cached until store, UI, fence, or server catalog refs change. */
export function readCachedSidebarProjectCatalog(
  store: SidebarProjectCatalogStore,
  servers: readonly PairedServerCatalog[]
): MobileProjectSectionCatalog {
  const canTrackWrites =
    typeof store.onStateWritten === 'function' &&
    (typeof store.getUI !== 'function' || typeof store.onUIChanged === 'function')
  if (!canTrackWrites) {
    return readSidebarProjectCatalog(store, servers)
  }
  let entry = ownCatalogCache.get(store)
  if (!entry) {
    const created: OwnCatalogCacheEntry = {
      revision: 0,
      cachedRevision: -1,
      servers: EMPTY_SERVERS,
      catalog: null
    }
    store.onStateWritten?.((domains, options) => {
      if (!options?.onlyExternalConversationLinks && savedWorkspaceCatalog(domains)) {
        created.revision += 1
      }
    })
    store.onUIChanged?.(() => {
      created.revision += 1
    })
    ownCatalogCache.set(store, created)
    entry = created
  }
  const sameServers =
    entry.servers.length === servers.length &&
    entry.servers.every((server, index) => server === servers[index])
  if (entry.catalog !== null && entry.cachedRevision === entry.revision && sameServers) {
    return entry.catalog
  }
  const revision = entry.revision
  const catalog = readSidebarProjectCatalog(store, servers)
  entry.catalog = catalog
  entry.cachedRevision = revision
  entry.servers = servers.length === 0 ? EMPTY_SERVERS : [...servers]
  return catalog
}
