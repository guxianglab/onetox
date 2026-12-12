import {
  LOCAL_EXECUTION_HOST_ID,
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import type { SleepingAgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-resume'
import { applyCommandToSession } from '../persistence/terminal-topology/pane-admission/terminal-pane-admission'
import type { PersistedUIState } from '../../shared/orca-profiles/persisted-ui-state-types'
import type { WorkspaceSessionState } from '../../shared/workspace-session/workspace-session-state-types'
import type { Store } from '../persistence/loading-store/store'
import { windowViewSaveForMain, type ReconnectFactsFor } from '../persistence/window-save-view'
import {
  parseWindowViewRecord,
  type WindowViewRecord
} from '../../shared/workspace-layout/persistence/window-view-record'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../shared/workspace-layout/layout-owner-switch'
import { formatShutdownCheckpointFailureReason } from '../../shared/app-lifecycle/shutdown/renderer-shutdown-events'
import { windowSessionWrite, withoutTeammateWindowView } from '../persistence/window-session-write'

export type RendererShutdownCapture = {
  /** `view`: on main-owned layouts, the window's view record of the partition (its saves carry no layout fields). */
  sessions: { state: WorkspaceSessionState; hostId?: ExecutionHostId; view?: unknown }[]
  ui: Partial<PersistedUIState>
}

export type ShutdownCheckpointResult = { ok: boolean }

export type RendererCheckpointStage = {
  staged: { ok: true } | { ok: false; error: string }
  durable: Promise<ShutdownCheckpointResult>
}

export type RendererShutdownCheckpointService = {
  stage(capture: RendererShutdownCapture): RendererCheckpointStage
}

export type QuitResumeRecordsFor = (session: WorkspaceSessionState) => SleepingAgentSessionRecord[]

/** Matches the will-quit teardown budget so a stalled disk can't strand a restart. */
export const SHUTDOWN_CHECKPOINT_FLUSH_DEADLINE_MS = 20_000

/** Apply only captured resume-record changes to existing panes so later wakes remain intact. */
function withQuitSleepRecords(
  hostId: string | undefined,
  session: WorkspaceSessionState,
  records: readonly SleepingAgentSessionRecord[]
): WorkspaceSessionState {
  const byWorkspace = Map.groupBy(records, (record) => record.worktreeId)
  let current = session
  for (const [workspace, workspaceRecords] of byWorkspace) {
    const change = applyCommandToSession(
      normalizeExecutionHostId(hostId) ?? LOCAL_EXECUTION_HOST_ID,
      current,
      {
        type: 'sleep',
        workspace,
        paneKeys: workspaceRecords.map((record) => record.paneKey),
        records: workspaceRecords,
        recordOnly: true
      }
    )
    current = change.session ?? current
  }
  return current
}

function flushStagedStateWithDeadline(store: Store): Promise<ShutdownCheckpointResult> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | null = null
  const deadline = new Promise<ShutdownCheckpointResult>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      console.error('[app] Timed out persisting staged renderer state')
      resolve({ ok: false })
    }, SHUTDOWN_CHECKPOINT_FLUSH_DEADLINE_MS)
  })
  // Retry superseded staged writes without chasing unrelated mutations beyond the shutdown deadline.
  const flush = store
    .flushPendingOrThrowAsync({ signal: controller.signal, drainToStableGeneration: false })
    .then((): ShutdownCheckpointResult => ({ ok: true }))
    .catch((error): ShutdownCheckpointResult => {
      console.error('[app] Failed to persist staged renderer state:', error)
      return { ok: false }
    })
  return Promise.race([flush, deadline]).finally(() => {
    if (timer) {
      clearTimeout(timer)
    }
  })
}

/** Keep main's layout, write the window's view record (scrollback included) and apply main's quit capture. */
function stagedSessionForMain(
  store: Store,
  state: WorkspaceSessionState,
  hostId: ExecutionHostId | undefined,
  view: WindowViewRecord | undefined,
  quitResumeRecordsFor: QuitResumeRecordsFor,
  reconnectFactsFor: ReconnectFactsFor | undefined
): WorkspaceSessionState {
  const session = store.getWorkspaceSession(hostId)
  const stored = withQuitSleepRecords(hostId, session, quitResumeRecordsFor(session))
  return windowViewSaveForMain(stored, state, hostId, view, reconnectFactsFor)
}

/** Stages synchronously so beforeunload can answer; durability is joined separately. */
export function createRendererShutdownCheckpointService(
  store: Store,
  quitResumeRecordsFor: QuitResumeRecordsFor = () => [],
  reconnectFactsFor?: ReconnectFactsFor
): RendererShutdownCheckpointService {
  return {
    stage(capture) {
      try {
        for (const { state: windowState, hostId, view } of capture.sessions) {
          // The same boundary as every window save: no teammates' partition, no view's entries.
          const state = windowSessionWrite(
            hostId,
            windowState,
            store.getWorkspaceSession(hostId)
          )
          if (state) {
            store.stageWorkspaceSessionBeforeUnload(
              ORCA_LAYOUT_OWNER_IS_MAIN
                ? stagedSessionForMain(
                    store,
                    state,
                    hostId,
                    withoutTeammateWindowView(parseWindowViewRecord(view)),
                    quitResumeRecordsFor,
                    reconnectFactsFor
                  )
                : state,
              hostId
            )
          }
        }
        store.updateUI(capture.ui)
      } catch (stagingError) {
        console.error('[app] Failed to stage renderer state before unload:', stagingError)
        // Main's console is not persisted in packaged builds; the renderer toast is the only place users see the cause.
        return {
          staged: { ok: false, error: formatShutdownCheckpointFailureReason(stagingError) },
          durable: Promise.resolve({ ok: false })
        }
      }
      return { staged: { ok: true }, durable: flushStagedStateWithDeadline(store) }
    }
  }
}
