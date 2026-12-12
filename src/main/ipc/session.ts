import { ipcMain } from 'electron'
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { parseTerminalSurfaceCloseTarget } from '../../shared/workspace-layout/terminal-surfaces/terminal-surface-close-target'
import { isFrozenOrcadSourceSessionPartition } from '../persistence/migrating-orcad-catalog/source/catalog/orcad-source-visibility'
import { visibleSessionHostIds } from '../persistence/migrating-orcad-catalog/retained-source/orcad-retained-source-session'
import { markAgentLaunchesClosedByUser } from '../agent-launch/agent-launch-pane-attachment'
import { windowViewPatchForMain, windowViewSaveForMain } from '../persistence/window-save-view'
import { windowWrittenWorkspaces } from '../persistence/window-session-written-workspaces'
import {
  parseWindowViewRecord,
  type WindowViewRecord
} from '../../shared/workspace-layout/persistence/window-view-record'
import { windowSaveKeepingMainSleepRecords } from '../persistence/window-save-sleep-records'
import type {
  WorkspaceSessionSetOptions,
  WorkspaceSessionSetResult
} from '../../shared/workspace-session/desktop-relay-write'
import { isNoopWindowSessionPatch } from '../persistence/window-session-patch-noop'
import { noteWindowSessionSaveUnchanged } from '../browser/extensions/tabs-and-windows/browser-extension-discarded-tabs'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../shared/workspace-layout/layout-owner-switch'
import type {
  WorkspaceSessionPatch,
  WorkspaceSessionState
} from '../../shared/workspace-session/workspace-session-state-types'
import {
  applyWorkspaceSessionEntriesPatch,
  storedDifferently,
  type WorkspaceSessionEntriesPatch,
  type WorkspaceSessionEntriesPatchResult
} from '../../shared/workspace-session/workspace-session-entries-patch'
import { getDefaultWorkspaceSession } from '../../shared/orca-profiles/constants'
import {
  refusesWindowWrites,
  windowSessionWrite,
  withoutTeammateWindowView
} from '../persistence/window-session-write'

export function registerSessionHandlers(store: Store, runtime: OrcaRuntimeService): void {
  // Why: renderer saves would change a fenced host's frozen source partition, or write back what a
  // WSL move rewrote under this window before main reloads it.
  const isFenced = (hostId?: string | null): boolean =>
    refusesWindowWrites(hostId) || isFrozenOrcadSourceSessionPartition(store, hostId)

  // Optional hostId preserves local-partition behavior for older renderers.
  ipcMain.handle('session:get', (_event, hostId?: string | null) => {
    return refusesWindowWrites(hostId)
      ? getDefaultWorkspaceSession()
      : store.getWorkspaceSession(hostId)
  })

  // Repo catalogs omit folder-only SSH hosts; enumerate session partitions directly (#12723).
  ipcMain.handle('session:list-host-ids', () => {
    return visibleSessionHostIds(store, store.getWorkspaceSessionHostIds())
  })

  // Main owns layout membership: it writes the window's view record into its own layout records.
  const sessionForMain = (
    args: WorkspaceSessionState,
    hostId: string | null | undefined,
    view: WindowViewRecord | undefined
  ) =>
    windowViewSaveForMain(
      store.getWorkspaceSession(hostId),
      args,
      hostId,
      view,
      (session, partition) => runtime.shutdownReconnectFactsFor(session, partition)
    )
  /** `entries`: the window's changed keys, when it sent only those. */
  const patchForMain = (
    args: WorkspaceSessionPatch,
    hostId: string | null | undefined,
    entries: WorkspaceSessionEntriesPatch | undefined,
    view: WindowViewRecord | undefined
  ) => {
    const stored = store.getWorkspaceSession(hostId)
    const { patch, touched, unkept } = windowViewPatchForMain(
      stored,
      args,
      hostId,
      view,
      (session, partition) => runtime.shutdownReconnectFactsFor(session, partition)
    )
    // Main merges layout fields itself, so the keys it wrote bound what the save changes.
    return {
      save: patch,
      written: touched ? windowWrittenWorkspaces(stored, patch, touched, entries) : undefined,
      unkept
    }
  }

  ipcMain.handle(
    'session:set',
    (
      _event,
      args: WorkspaceSessionState,
      hostId?: string | null,
      options?: WindowSessionSetOptions
    ): WorkspaceSessionSetResult => {
      const stored = isFenced(hostId) ? null : store.getWorkspaceSession(hostId)
      const own = stored && windowSessionWrite(hostId, args, stored)
      if (!stored || !own) {
        return { status: 'skipped' }
      }
      const save = own
      const next = ORCA_LAYOUT_OWNER_IS_MAIN
        ? sessionForMain(
            save,
            hostId,
            withoutTeammateWindowView(parseWindowViewRecord(options?.view))
          )
        : windowSaveKeepingMainSleepRecords(stored, save, 'set')
      store.setWorkspaceSession(next, hostId)
      return { status: 'applied' }
    }
  )

  /** The window's view record of the workspaces main owns (main-owned layouts). */
  const patchWindowSession = (
    toPatch: (stored: WorkspaceSessionState) => WorkspaceSessionPatch,
    hostId: string | null | undefined,
    entries?: WorkspaceSessionEntriesPatch,
    view?: WindowViewRecord
  ): Omit<WorkspaceSessionEntriesPatchResult, 'normalizedFields'> & {
    unkept?: Record<string, string[]>
  } => {
    const stored = isFenced(hostId) ? null : store.getWorkspaceSession(hostId)
    const own = stored && windowSessionWrite(hostId, toPatch(stored), stored)
    if (!stored || !own) {
      return { status: 'skipped' }
    }
    const args = own
    const { save, written, unkept } = ORCA_LAYOUT_OWNER_IS_MAIN
      ? patchForMain(args, hostId, entries, withoutTeammateWindowView(view))
      : {
          save: windowSaveKeepingMainSleepRecords(stored, args, 'patch'),
          written: undefined,
          unkept: undefined
        }
    if (
      ORCA_LAYOUT_OWNER_IS_MAIN
        ? Object.keys(save).length === 0
        : isNoopWindowSessionPatch(stored, save)
    ) {
      noteWindowSessionSaveUnchanged(hostId)
      return { status: 'unchanged', ...(unkept ? { unkept } : {}) }
    }
    store.patchWorkspaceSession(save, hostId, written)
    return { status: 'applied', ...(unkept ? { unkept } : {}) }
  }

  // `view`: the window's view record of the workspaces main owns (main-owned layouts).
  ipcMain.handle(
    'session:patch',
    (_event, args: WorkspaceSessionPatch, hostId?: string | null, view?: unknown) => {
      patchWindowSession(() => args, hostId, undefined, parseWindowViewRecord(view))
    }
  )

  // Changed keys only: rebuilt into whole fields from the stored partition, then saved as a patch.
  ipcMain.handle(
    'session:patch-entries',
    (
      _event,
      args: WorkspaceSessionEntriesPatch,
      hostId?: string | null,
      _relays?: unknown,
      view?: unknown
    ): WorkspaceSessionEntriesPatchResult => {
      const { unkept, ...result } = patchWindowSession(
        (stored) => applyWorkspaceSessionEntriesPatch(stored, args),
        hostId,
        args,
        parseWindowViewRecord(view)
      )
      if (result.status === 'skipped') {
        return result
      }
      // Normalization, fences and main's sleep records can store something else, saved or not.
      const differ = storedDifferently(store.getWorkspaceSession(hostId), args)
      // View facts main did not keep go again too: their layout fields never reach the comparison above.
      const normalizedEntries: Record<string, string[]> = { ...differ.entries }
      for (const [field, keys] of Object.entries(unkept ?? {})) {
        normalizedEntries[field] = [...new Set([...(normalizedEntries[field] ?? []), ...keys])]
      }
      return {
        ...result,
        ...(differ.fields.length > 0 ? { normalizedFields: differ.fields } : {}),
        ...(Object.keys(normalizedEntries).length > 0 ? { normalizedEntries } : {})
      }
    }
  )

  // Window saves cannot shrink main-owned membership; closes must commit explicitly.
  ipcMain.handle(
    'session:close-terminal-surface',
    (_event, args: { worktreeId?: unknown; target?: unknown; reason?: unknown } | undefined) => {
      const target = parseTerminalSurfaceCloseTarget(args?.target)
      if (typeof args?.worktreeId !== 'string' || !target) {
        throw new Error('invalid_terminal_surface')
      }
      // Only main may close tabs for process exit.
      const reason = args.reason === 'cleanup' ? 'cleanup' : 'user'
      if (reason === 'user') {
        markAgentLaunchesClosedByUser(args.worktreeId, target)
      }
      return runtime.closeTerminalSurfaceFromRenderer({
        worktreeId: args.worktreeId,
        target,
        reason
      })
    }
  )

  ipcMain.handle('session:flush', () => {
    // Lifecycle success requires durable writes; Store.flush only logs failures.
    return store.flushPendingOrThrowAsync()
  })

  ipcMain.handle(
    'session:read-terminal-scrollback',
    (_event, args: { ref?: unknown } | undefined) =>
      typeof args?.ref === 'string' ? store.readTerminalScrollbackSnapshotAsync(args.ref) : null
  )
}
