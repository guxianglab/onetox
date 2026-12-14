import { ProducerRevision } from '../producer-revision'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { MobileRelayServerWorktreeRow } from '../../../../shared/remote-runtime/relay/mobile-relay-hosts-contract'
import type { PairedServerRowsSnapshot } from '../../../../shared/sidebar-list/feed-facts/paired-server-rows'
import type { PairedServerCatalog } from '../../../../shared/sidebar-list/catalog/sidebar-project-catalog'

export const FALLBACK_REFRESH_MS = 30_000

/** Mobile-desktop relay was removed; paired-server rows stay empty in local enterprise builds. */
export class PairedServerRowsProducer {
  readonly revision = new ProducerRevision()

  constructor(_options: {
    hasDemand: () => boolean
    hostLabelOverrides: () => ReadonlyMap<ExecutionHostId, string>
  }) {}

  attach(_hosts: unknown): () => void {
    return () => {}
  }

  async sync(): Promise<void> {}

  async snapshot(): Promise<PairedServerRowsSnapshot> {
    return { revision: this.revision.value, servers: [] }
  }

  async withPreparedSnapshot<T>(consume: (snapshot: PairedServerRowsSnapshot) => T): Promise<T> {
    return consume({ revision: this.revision.value, servers: [] })
  }

  async refresh(_environmentId: string): Promise<void> {}

  rows(_environmentId: string, _fence: string): readonly MobileRelayServerWorktreeRow[] | null {
    return null
  }

  sentAt(_environmentId: string, _fence: string): number | null {
    return null
  }

  catalogs(): PairedServerCatalog[] {
    return []
  }
}
