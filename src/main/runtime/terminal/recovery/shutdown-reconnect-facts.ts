// Derive shutdown reconnect facts from main-owned layout and terminal records, matching window capture rules without depending on window saves.

import { isPaneSleepRecord } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { collectLayoutLeafIdsInOrder } from '../../../../shared/workspace-layout/terminal-topology/terminal-pane-tree'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session/workspace-session-state-types'

export type ShutdownReconnectFacts = Pick<WorkspaceSessionState, 'activeWorktreeIdsOnShutdown'>

export type ReconnectFactSources = {
  /** A terminal of this machine main's records show running. */
  isLiveLocalPty: (ptyId: string) => boolean
}

/** Every terminal a tab's panes name, in tree order, then its tab-level id. */
function tabPtyIds(session: WorkspaceSessionState, tabId: string, tabPtyId: string | null) {
  const layout = session.terminalLayoutsByTabId[tabId]
  const byLeaf = layout?.ptyIdsByLeafId ?? {}
  const leafIds = collectLayoutLeafIdsInOrder(layout?.root ?? null)
  const records = session.sleepingAgentSessionsByPaneKey ?? {}
  // A running agent's live or quit resume record is not a sleep.
  const slept = (leafId: string | undefined): boolean => {
    const record = leafId ? records[`${tabId}:${leafId}`] : undefined
    return record !== undefined && isPaneSleepRecord(record)
  }
  const panes = leafIds.flatMap((leafId) => {
    const ptyId = byLeaf[leafId]
    return ptyId ? [{ ptyId, sleeping: slept(leafId) }] : []
  })
  // A tab-level id is its single pane's: slept when that pane is.
  if (tabPtyId && !panes.some((pane) => pane.ptyId === tabPtyId)) {
    const solePaneSleeping = leafIds.length === 1 && slept(leafIds[0])
    panes.push({ ptyId: tabPtyId, sleeping: solePaneSleeping })
  }
  return panes
}

export function deriveShutdownReconnectFacts(
  session: WorkspaceSessionState,
  sources: ReconnectFactSources
): ShutdownReconnectFacts {
  return {
    activeWorktreeIdsOnShutdown: Object.entries(session.tabsByWorktree)
      .filter(([, tabs]) =>
        tabs.some((tab) =>
          tabPtyIds(session, tab.id, tab.ptyId).some((pane) => sources.isLiveLocalPty(pane.ptyId))
        )
      )
      .map(([worktreeId]) => worktreeId)
  }
}
