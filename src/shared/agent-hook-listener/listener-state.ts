import {
  createAgentStatusLegacyAdapter,
  type AgentStatusLegacyAdapter,
  type AgentStatusLegacyAdapterOptions,
  type AgentStatusLegacyAdmissionMode
} from '../agent-status/transport/agent-status-legacy-adapter'
import type { AgentStatusLegacyIngressCaller } from '../agent-status/transport/agent-status-legacy-ingress-manifest'
import type { AgentHookEventPayload, ToolSnapshot } from './listener-event'
import {
  deletePaneScopedCacheEntry,
  movePaneScopedMapEntries
} from './pane-scoped-cache-entries'
import type { HookRootAttempt } from './presence/hook-process-root-evidence'
import {
  moveOpenCodeSessionBindings,
  unbindOpenCodeSessionsOfPane,
  type OpenCodeSessionBinding
} from './opencode-session-registry'
import type { DshPaneState } from './providers/dsh/dsh-events'

/** Per-listener-instance caches needing per-PTY teardown. */
export type HookListenerState = {
  warnedVersions: Set<string>
  warnedEnvs: Set<string>
  lastPromptByPaneKey: Map<string, string>
  lastToolByPaneKey: Map<string, ToolSnapshot>
  eventReplyCandidate: string | undefined
  lastStatusByPaneKey: ReadonlyMap<string, AgentHookEventPayload>
  hookRootAttempts: Map<string, HookRootAttempt>
  opencodeSessionPaneBySessionId: Map<string, OpenCodeSessionBinding>
  lastLaunchTokenByPaneKey: Map<string, string>
  childSessionIdsByPaneKey: Map<string, Set<string>>
  dshPaneStateByPaneKey: Map<string, DshPaneState>
}

const legacyStatusAdapterByState = new WeakMap<HookListenerState, AgentStatusLegacyAdapter>()

function legacyStatusAdapter(state: HookListenerState): AgentStatusLegacyAdapter {
  const adapter = legacyStatusAdapterByState.get(state)
  if (!adapter) {
    throw new Error('Hook listener state has no legacy agent-status adapter')
  }
  return adapter
}

export function createHookListenerState(
  options: AgentStatusLegacyAdapterOptions = {}
): HookListenerState {
  const adapter = createAgentStatusLegacyAdapter(options)
  const state: HookListenerState = {
    warnedVersions: new Set(),
    warnedEnvs: new Set(),
    lastPromptByPaneKey: new Map(),
    lastToolByPaneKey: new Map(),
    eventReplyCandidate: undefined,
    lastStatusByPaneKey: adapter.view,
    hookRootAttempts: new Map(),
    opencodeSessionPaneBySessionId: new Map(),
    lastLaunchTokenByPaneKey: new Map(),
    childSessionIdsByPaneKey: new Map(),
    dshPaneStateByPaneKey: new Map()
  }
  legacyStatusAdapterByState.set(state, adapter)
  return state
}

export function admitLegacyAgentStatus(
  state: HookListenerState,
  caller: AgentStatusLegacyIngressCaller,
  entry: AgentHookEventPayload,
  mode: AgentStatusLegacyAdmissionMode,
  options?: { moveToEnd?: boolean }
): boolean {
  return legacyStatusAdapter(state).admit(caller, mode, entry, options)
}

export function canAdmitLegacyAgentStatusEntry(
  state: HookListenerState,
  caller: AgentStatusLegacyIngressCaller,
  entry: AgentHookEventPayload,
  mode: AgentStatusLegacyAdmissionMode
): boolean {
  return legacyStatusAdapter(state).canAdmit(caller, mode, entry)
}

export function deleteLegacyAgentStatus(state: HookListenerState, paneKey: string): boolean {
  return legacyStatusAdapter(state).delete(paneKey)
}

export function clearLegacyAgentStatuses(state: HookListenerState): void {
  legacyStatusAdapter(state).clear()
}

export function moveLegacyAgentStatuses(state: HookListenerState, from: string, to: string): void {
  legacyStatusAdapter(state).move(from, to)
}

export function getLegacyStatusListingOrder(
  state: HookListenerState,
  paneKey: string
): number | undefined {
  return legacyStatusAdapter(state).listingOrder(paneKey)
}

export function clearPaneProcessCacheState(state: HookListenerState, paneKey: string): void {
  deletePaneScopedCacheEntry(state.lastPromptByPaneKey, paneKey)
  deletePaneScopedCacheEntry(state.lastToolByPaneKey, paneKey)
  unbindOpenCodeSessionsOfPane(state, paneKey)
  deletePaneScopedCacheEntry(state.lastLaunchTokenByPaneKey, paneKey)
  state.childSessionIdsByPaneKey.delete(paneKey)
  state.dshPaneStateByPaneKey.delete(paneKey)
  deletePaneScopedCacheEntry(state.hookRootAttempts, paneKey)
}

export function clearPaneCacheState(state: HookListenerState, paneKey: string): void {
  clearPaneProcessCacheState(state, paneKey)
  clearPaneStatusCacheState(state, paneKey)
}

export function clearPaneStatusCacheState(state: HookListenerState, paneKey: string): void {
  deleteLegacyAgentStatus(state, paneKey)
  for (const key of state.lastStatusByPaneKey.keys()) {
    if (key.startsWith(`${paneKey}\0`)) {
      deleteLegacyAgentStatus(state, key)
    }
  }
}

export function movePaneCacheState(
  state: HookListenerState,
  fromPaneKey: string,
  toPaneKey: string
): void {
  if (fromPaneKey === toPaneKey) {
    return
  }
  movePaneScopedMapEntries(state.lastPromptByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.lastToolByPaneKey, fromPaneKey, toPaneKey)
  moveLegacyAgentStatuses(state, fromPaneKey, toPaneKey)
  moveOpenCodeSessionBindings(state, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.lastLaunchTokenByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.childSessionIdsByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.dshPaneStateByPaneKey, fromPaneKey, toPaneKey)
}

export function clearPaneTurnCacheState(state: HookListenerState, paneKey: string): void {
  state.lastPromptByPaneKey.delete(paneKey)
  state.lastToolByPaneKey.delete(paneKey)
}

export function clearAllListenerCaches(state: HookListenerState): void {
  state.lastPromptByPaneKey.clear()
  state.lastToolByPaneKey.clear()
  clearLegacyAgentStatuses(state)
  state.warnedVersions.clear()
  state.warnedEnvs.clear()
  state.opencodeSessionPaneBySessionId.clear()
  state.lastLaunchTokenByPaneKey.clear()
  state.childSessionIdsByPaneKey.clear()
  state.dshPaneStateByPaneKey.clear()
  state.hookRootAttempts.clear()
}
