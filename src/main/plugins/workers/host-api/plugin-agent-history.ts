import type { PluginRuntimeRpc } from './plugin-host-runtime-call'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'

export type PluginHistorySession = {
  agent: string
  sessionId: string
  title: string
  cwd: string | null
  cwdAliases?: readonly string[]
  branch: string | null
  filePath: string | null
  codexHome: string | null
  hostId: string
  createdAt: number | null
  updatedAt: number
  messageCount: number
  totalTokens: number
}

export type PluginHistoryRead = {
  /** Newest first. */
  sessions: readonly PluginHistorySession[]
  /** The read may have stopped at a vault budget, so older sessions may exist that it lacks. */
  depthReached: boolean
}

/** How long a read answers every plugin before the next call revalidates it. */
export const PLUGIN_HISTORY_TTL_MS = 30_000

// The Agent Session vault (and its `aiVault.listSessions` source) is gone, so plugin
// `agent.listSessions` has no history to scan: every read answers empty.

export function pluginAgentHistory(
  _call: PluginRuntimeRpc,
  _owner: PluginRuntimeRpc,
  _scopePath: string | null
): Promise<PluginHistoryRead> {
  return Promise.resolve({ sessions: [], depthReached: false })
}

/** A workspace a session may have run in: its public id, host and folder. */
export type PluginHistoryWorkspace = { id: string; hostId: string | null; path: string }

/** Whether a workspace row lives on this computer, where its history was read. */
export function isLocalHistoryWorkspace(row: Pick<PluginHistoryWorkspace, 'hostId'>): boolean {
  return row.hostId === null || row.hostId === LOCAL_EXECUTION_HOST_ID
}

/**
 * The workspace each session ran in: the deepest of this computer's workspaces holding its
 * folder. With no history, no session maps to a workspace.
 */
export async function pluginHistoryWorkspaceMatcher(
  workspaces: readonly PluginHistoryWorkspace[]
): Promise<(session: { cwd: string | null }) => string | null> {
  void workspaces
  return () => null
}
