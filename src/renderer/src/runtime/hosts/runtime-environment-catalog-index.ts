import type { PublicKnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'

type RuntimeEnvironmentCatalog = readonly PublicKnownRuntimeEnvironment[]

type RuntimeEnvironmentCatalogIndex = {
  byId: ReadonlyMap<string, PublicKnownRuntimeEnvironment>
}

// Why: store selectors run on every app-store write; the catalog array is replaced, never mutated,
// so one pass per catalog keeps those selectors O(1) between catalog changes.
const indexes = new WeakMap<RuntimeEnvironmentCatalog, RuntimeEnvironmentCatalogIndex>()

function catalogIndex(catalog: RuntimeEnvironmentCatalog): RuntimeEnvironmentCatalogIndex {
  let index = indexes.get(catalog)
  if (!index) {
    const byId = new Map<string, PublicKnownRuntimeEnvironment>()
    for (const environment of catalog) {
      // First wins, as `find` would.
      if (!byId.has(environment.id)) {
        byId.set(environment.id, environment)
      }
    }
    index = { byId }
    indexes.set(catalog, index)
  }
  return index
}

export function runtimeEnvironmentById(
  catalog: RuntimeEnvironmentCatalog | undefined,
  environmentId: string
): PublicKnownRuntimeEnvironment | undefined {
  return catalog ? catalogIndex(catalog).byId.get(environmentId) : undefined
}
