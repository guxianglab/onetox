import type { WindowViewRecord } from '../workspace-layout/persistence/window-view-record'
import type { ExecutionHostId } from '../execution-host/execution-host'

export const DESKTOP_RELAY_WRITE_VERSION = 1

/** The desktop window's relay ids for one host partition. A baseline carries every id the window holds
 *  there; `complete` then means an owned id it leaves out has ended. A delta (after a baseline main
 *  accepted) sets and removes only the ids it names. */
export type DesktopRelayHostWrite = {
  relayIdsByTabId: Record<string, string>
  complete: boolean
  /** Present on a delta: the ids the window no longer holds. */
  removedTabIds?: string[]
}

/** The desktop window's relay ids, per host partition, for main to apply by ownership. */
export type DesktopRelayWrite = {
  version: typeof DESKTOP_RELAY_WRITE_VERSION
  hosts: (DesktopRelayHostWrite & { hostId: ExecutionHostId })[]
}

/** A full partition save. `relays: 'separate'`: main keeps its stored relay ids, except that it applies
 *  `carried` (this partition's relay ids) by ownership in the same publish. */
export type WorkspaceSessionSetOptions = {
  relays?: 'separate'
  carried?: DesktopRelayWrite['hosts'][number]
  /** Main-owned layouts: the window's view record of the partition (the snapshot carries no layout fields). */
  view?: WindowViewRecord
}

/** `relays`: how main took `carried`, absent when nothing was carried or the save was skipped. */
export type WorkspaceSessionSetResult = {
  status: 'applied' | 'skipped'
  relays?: 'applied' | 'unchanged' | 'refused'
}

export type DesktopRelayWriteResult = {
  applied: ExecutionHostId[]
  unchanged: ExecutionHostId[]
  /** Fenced partitions (a frozen source, a held move): nothing changed; resend later. */
  skipped: ExecutionHostId[]
  /** Applied hosts where main kept an id it holds in place of the window's; resend a baseline later. */
  refused: ExecutionHostId[]
}
