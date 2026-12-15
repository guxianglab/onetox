// Which hosts' live project catalogs already applied to the store.
import type { AppState } from '../types'

const liveListHostsByStore = new WeakMap<() => AppState, Set<string>>()

/** Any live answer may drop a row, even one requested before it landed. */
export function noteLiveRepoCatalogApplied(get: () => AppState, hostId: string): void {
  let hosts = liveListHostsByStore.get(get)
  if (!hosts) {
    hosts = new Set()
    liveListHostsByStore.set(get, hosts)
  }
  hosts.add(hostId)
}

/** Where the store's whole project list for the host came from; null while none has landed. */
export function repoCatalogSource(get: () => AppState, hostId: string): 'live' | null {
  return liveListHostsByStore.get(get)?.has(hostId) === true ? 'live' : null
}
