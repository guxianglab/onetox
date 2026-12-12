import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { getConnectionIdFromState } from '@/lib/workspace/ownership/connection-owner-resolution'
import {
  resolveWorktreeHostConnection,
  type WorktreeHostConnection
} from '@/lib/workspace/ownership/worktree-host-connection-phase'
import { isNativeChatTranscriptLocalReadable } from '../../../../../shared/native-chat/transcript/messages/native-chat-transcript-readability'

export type TerminalPaneHostState = {
  nativeChatTranscriptIsLocalReadable: boolean
  sshReconnectEnvironmentId: string | null
  /** The failure detail behind the status; the overlay shows only a canned sentence without it. */
  sshReconnectError: string | null
  sshReconnectStatus: WorktreeHostConnection['publishedStatus']
  sshReconnectTargetId: string | null
  sshReconnectTargetLabel: string
  sshReconnectTargetRemoved: boolean
}

function computeTerminalPaneHostState(
  state: AppState,
  statuses: RuntimeStatuses,
  worktreeId: string
): TerminalPaneHostState {
  const connectionId = getConnectionIdFromState(state, worktreeId)
  const nativeChatTranscriptIsLocalReadableResult =
    isNativeChatTranscriptLocalReadable(connectionId)
  const host = resolveWorktreeHostConnection(state, statuses, worktreeId, connectionId)
  if (!host.targetId) {
    return {
      nativeChatTranscriptIsLocalReadable: nativeChatTranscriptIsLocalReadableResult,
      sshReconnectEnvironmentId: null,
      sshReconnectError: null,
      sshReconnectStatus: null,
      sshReconnectTargetId: null,
      sshReconnectTargetLabel: '',
      sshReconnectTargetRemoved: false
    }
  }
  // Directly dialed SSH hosts are gone; a leftover target id stays unverifiable, not down.
  return {
    nativeChatTranscriptIsLocalReadable: nativeChatTranscriptIsLocalReadableResult,
    sshReconnectEnvironmentId: host.environmentId,
    sshReconnectError: null,
    sshReconnectStatus: host.publishedStatus,
    sshReconnectTargetId: host.targetId,
    sshReconnectTargetLabel: host.targetId,
    sshReconnectTargetRemoved: false
  }
}

function isSameHostState(a: TerminalPaneHostState, b: TerminalPaneHostState): boolean {
  return (
    a.nativeChatTranscriptIsLocalReadable === b.nativeChatTranscriptIsLocalReadable &&
    a.sshReconnectEnvironmentId === b.sshReconnectEnvironmentId &&
    a.sshReconnectError === b.sshReconnectError &&
    a.sshReconnectStatus === b.sshReconnectStatus &&
    a.sshReconnectTargetId === b.sshReconnectTargetId &&
    a.sshReconnectTargetLabel === b.sshReconnectTargetLabel &&
    a.sshReconnectTargetRemoved === b.sshReconnectTargetRemoved
  )
}

// Identity checks must not keep a retired store alive after the last pane unmounts.
let cachedState: WeakRef<AppState> | null = null
let cachedStatuses: WeakRef<RuntimeStatuses> | null = null
let cachedByWorktreeId = new Map<string, TerminalPaneHostState>()
let previousByWorktreeId = new Map<string, TerminalPaneHostState>()

/** Memoize host resolution by whole store identity: ownership spans repo, folder, runtime and SSH state, so narrower keys can miss changes. Resolve once per worktree/publication and reuse unchanged results to avoid per-pane allocations. */
export function selectTerminalPaneHostState(
  state: AppState,
  statuses: RuntimeStatuses,
  worktreeId: string
): TerminalPaneHostState {
  if (state !== cachedState?.deref() || statuses !== cachedStatuses?.deref()) {
    previousByWorktreeId = cachedByWorktreeId
    cachedByWorktreeId = new Map()
    cachedState = new WeakRef(state)
    cachedStatuses = new WeakRef(statuses)
  }
  const cached = cachedByWorktreeId.get(worktreeId)
  if (cached) {
    return cached
  }
  const next = computeTerminalPaneHostState(state, statuses, worktreeId)
  const previous = previousByWorktreeId.get(worktreeId)
  const result = previous && isSameHostState(previous, next) ? previous : next
  cachedByWorktreeId.set(worktreeId, result)
  return result
}
