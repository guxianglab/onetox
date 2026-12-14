import type { WindowViewRecord } from '../../../shared/workspace-layout/persistence/window-view-record'
import type {
  WorkspaceSessionPatch,
  WorkspaceSessionState
} from '../../../shared/workspace-session/workspace-session-state-types'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import type {
  WorkspaceSessionEntriesPatch,
  WorkspaceSessionEntriesPatchResult
} from '../../../shared/workspace-session/workspace-session-entries-patch'
import type {
  WorkspaceSessionSetOptions,
  WorkspaceSessionSetResult
} from '../../../shared/workspace-session/desktop-relay-write'
import type { TerminalSurfaceCloseTarget } from '../../../shared/workspace-layout/terminal-surfaces/terminal-surface-close-target'

export type WorkspaceSessionApi = {
  session: {
    // Omitted hostId selects the local persistence partition.
    get: (hostId?: ExecutionHostId) => Promise<WorkspaceSessionState>
    /** Read persisted partitions at boot; the host catalog may omit some. */
    listHostIds: () => Promise<ExecutionHostId[]>
    // `view`: main-owned layouts' view record of the partition; the patch then carries no layout fields.
    set: (
      args: WorkspaceSessionState,
      hostId?: ExecutionHostId,
      options?: WorkspaceSessionSetOptions
    ) => Promise<WorkspaceSessionSetResult | void>
    /** `view`: main-owned layouts' view record of the partition; the patch then carries no layout fields. */
    patch: (
      args: WorkspaceSessionPatch,
      hostId?: ExecutionHostId,
      view?: WindowViewRecord
    ) => Promise<void>
    /** Changed keys only; absent where the session store takes whole fields (paired web client). */
    patchEntries?: (
      args: WorkspaceSessionEntriesPatch,
      hostId?: ExecutionHostId,
      /** Main-owned layouts: the window's view record of the workspaces whose entries changed. */
      view?: WindowViewRecord
    ) => Promise<WorkspaceSessionEntriesPatchResult>
    /** Commits a terminal tab or split-pane close into main's membership. */
    closeTerminalSurface: (args: {
      worktreeId: string
      target: TerminalSurfaceCloseTarget
      reason?: 'user' | 'cleanup'
    }) => Promise<void>
    flush: () => Promise<void>
    readTerminalScrollback: (args: { ref: string }) => Promise<string | null>
  }
}
