import type { ClaudeLeadTurnState, CodexLeadTurnState } from './main-agent-turn-state'
import {
  createAgentStatusLegacyAdapter,
  type AgentStatusLegacyAdapter,
  type AgentStatusLegacyAdapterOptions,
  type AgentStatusLegacyAdmissionMode
} from '../agent-status/transport/agent-status-legacy-adapter'
import type { AgentStatusLegacyIngressCaller } from '../agent-status/transport/agent-status-legacy-ingress-manifest'
import type { ClaudeLaunchedBackgroundTasks } from './providers/claude/background-tasks/claude-owed-task-notifications'
import type { ClaudeSubagentRoster } from './providers/claude/lifecycle/claude-subagent-roster'
import type { ClaudeToolRequest } from './claude-tool-request-identity'
import type { CodexSubagentRoster } from './providers/codex/codex-subagent-roster'
import { retireAntigravityPaneTranscripts } from './providers/antigravity/antigravity-transcript-async-reads'
import type { AntigravityTranscriptCache } from './providers/antigravity/antigravity-transcript-prefetch-scope'
import { retireCodexPaneTranscripts } from './providers/codex/codex-pane-transcript-retirement'
import type { CodexSubagentTranscriptState } from './providers/codex/codex-subagent-transcript'
import type { CodexAsyncQuestions } from './providers/codex/codex-async-questions'
import type { AgentHookEventPayload, AntigravityChildWork, ToolSnapshot } from './listener-event'
import {
  deletePaneScopedCacheEntry,
  movePaneScopedMapEntries,
  movePaneScopedSetEntries
} from './pane-scoped-cache-entries'
import type { HookRootAttempt } from './presence/hook-process-root-evidence'
import {
  moveOpenCodeSessionBindings,
  unbindOpenCodeSessionsOfPane,
  type OpenCodeSessionBinding
} from './opencode-session-registry'
import type { ClaudePromptTurns } from './providers/claude/lifecycle/claude-prompt-turn-order'
import type { DshPaneState } from './providers/dsh/dsh-events'

/** Per-listener-instance caches needing per-PTY teardown. */
export type HookListenerState = {
  warnedVersions: Set<string>
  warnedEnvs: Set<string>
  lastPromptByPaneKey: Map<string, string>
  lastToolByPaneKey: Map<string, ToolSnapshot>
  eventReplyCandidate: string | undefined
  lastStatusByPaneKey: ReadonlyMap<string, AgentHookEventPayload>
  antigravityCompletedTranscriptByPaneKey: Map<string, string>
  antigravityTranscriptCache: AntigravityTranscriptCache
  antigravityChildWorkByPaneKey: Map<string, AntigravityChildWork>
  claudeSubagentRosterByPaneKey: Map<string, ClaudeSubagentRoster>
  claudeLeadStateByPaneKey: Map<string, ClaudeLeadTurnState>
  claudeOpenToolUsesByPaneKey: Map<string, ClaudeToolRequest[]>
  claudeUnconfirmedRestoredStatusPaneKeys: Set<string>
  claudeRunningNonAgentTasksByPaneKey: Map<string, readonly string[]>
  claudeActiveSessionCronPaneKeys: Set<string>
  claudeLaunchedBackgroundTasksByPaneKey: Map<string, ClaudeLaunchedBackgroundTasks>
  claudeConsumedCompactPromptIdByPaneKey: Map<string, string>
  claudePromptTurnsByPaneKey: Map<string, ClaudePromptTurns>
  claudeSessionOwnerByPaneKey: Map<string, string>
  hookRootAttempts: Map<string, HookRootAttempt>
  codexSubagentRosterByPaneKey: Map<string, CodexSubagentRoster>
  codexSubagentTranscriptByPaneKey: Map<string, CodexSubagentTranscriptState>
  codexLeadStateByPaneKey: Map<string, CodexLeadTurnState>
  codexAsyncQuestionsByPaneKey: Map<string, CodexAsyncQuestions>
  codexEphemeralForkSessionsByPaneKey: Map<string, string[]>
  codexHeldEphemeralStartByPaneKey: Map<string, string>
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
    antigravityCompletedTranscriptByPaneKey: new Map(),
    antigravityTranscriptCache: { origins: new Map(), prompts: new Map() },
    antigravityChildWorkByPaneKey: new Map(),
    claudeSubagentRosterByPaneKey: new Map(),
    claudeLeadStateByPaneKey: new Map(),
    claudeOpenToolUsesByPaneKey: new Map(),
    claudeUnconfirmedRestoredStatusPaneKeys: new Set(),
    claudeRunningNonAgentTasksByPaneKey: new Map(),
    claudeActiveSessionCronPaneKeys: new Set(),
    claudeLaunchedBackgroundTasksByPaneKey: new Map(),
    claudeConsumedCompactPromptIdByPaneKey: new Map(),
    claudePromptTurnsByPaneKey: new Map(),
    claudeSessionOwnerByPaneKey: new Map(),
    hookRootAttempts: new Map(),
    codexSubagentRosterByPaneKey: new Map(),
    codexSubagentTranscriptByPaneKey: new Map(),
    codexLeadStateByPaneKey: new Map(),
    codexAsyncQuestionsByPaneKey: new Map(),
    codexEphemeralForkSessionsByPaneKey: new Map(),
    codexHeldEphemeralStartByPaneKey: new Map(),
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
  retireAntigravityPaneTranscripts(state, paneKey)
  deletePaneScopedCacheEntry(state.claudeConsumedCompactPromptIdByPaneKey, paneKey)
  state.claudePromptTurnsByPaneKey.delete(paneKey)
  state.claudeSubagentRosterByPaneKey.delete(paneKey)
  state.claudeLeadStateByPaneKey.delete(paneKey)
  state.claudeOpenToolUsesByPaneKey.delete(paneKey)
  state.claudeUnconfirmedRestoredStatusPaneKeys.delete(paneKey)
  state.claudeRunningNonAgentTasksByPaneKey.delete(paneKey)
  state.claudeActiveSessionCronPaneKeys.delete(paneKey)
  state.claudeLaunchedBackgroundTasksByPaneKey.delete(paneKey)
  state.claudeSessionOwnerByPaneKey.delete(paneKey)
  retireCodexPaneTranscripts(state, paneKey)
  state.codexLeadStateByPaneKey.delete(paneKey)
  state.codexAsyncQuestionsByPaneKey.delete(paneKey)
  state.codexEphemeralForkSessionsByPaneKey.delete(paneKey)
  state.codexHeldEphemeralStartByPaneKey.delete(paneKey)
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
  retireAntigravityPaneTranscripts(state, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudeConsumedCompactPromptIdByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudePromptTurnsByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudeSubagentRosterByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudeLeadStateByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudeOpenToolUsesByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedSetEntries(state.claudeUnconfirmedRestoredStatusPaneKeys, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudeRunningNonAgentTasksByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedSetEntries(state.claudeActiveSessionCronPaneKeys, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudeLaunchedBackgroundTasksByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.claudeSessionOwnerByPaneKey, fromPaneKey, toPaneKey)
  retireCodexPaneTranscripts(state, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.codexLeadStateByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.codexAsyncQuestionsByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.codexEphemeralForkSessionsByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.codexHeldEphemeralStartByPaneKey, fromPaneKey, toPaneKey)
  moveOpenCodeSessionBindings(state, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.lastLaunchTokenByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.childSessionIdsByPaneKey, fromPaneKey, toPaneKey)
  movePaneScopedMapEntries(state.dshPaneStateByPaneKey, fromPaneKey, toPaneKey)
}

export function clearPaneTurnCacheState(state: HookListenerState, paneKey: string): void {
  state.lastPromptByPaneKey.delete(paneKey)
  state.lastToolByPaneKey.delete(paneKey)
  state.antigravityCompletedTranscriptByPaneKey.delete(paneKey)
  state.antigravityChildWorkByPaneKey.delete(paneKey)
}

export function clearAllListenerCaches(state: HookListenerState): void {
  state.lastPromptByPaneKey.clear()
  state.lastToolByPaneKey.clear()
  clearLegacyAgentStatuses(state)
  retireAntigravityPaneTranscripts(state)
  state.claudeConsumedCompactPromptIdByPaneKey.clear()
  state.claudePromptTurnsByPaneKey.clear()
  state.warnedVersions.clear()
  state.warnedEnvs.clear()
  state.claudeSubagentRosterByPaneKey.clear()
  state.claudeLeadStateByPaneKey.clear()
  state.claudeOpenToolUsesByPaneKey.clear()
  state.claudeUnconfirmedRestoredStatusPaneKeys.clear()
  state.claudeRunningNonAgentTasksByPaneKey.clear()
  state.claudeActiveSessionCronPaneKeys.clear()
  state.claudeLaunchedBackgroundTasksByPaneKey.clear()
  state.claudeSessionOwnerByPaneKey.clear()
  retireCodexPaneTranscripts(state)
  state.codexLeadStateByPaneKey.clear()
  state.codexAsyncQuestionsByPaneKey.clear()
  state.codexEphemeralForkSessionsByPaneKey.clear()
  state.codexHeldEphemeralStartByPaneKey.clear()
  state.opencodeSessionPaneBySessionId.clear()
  state.lastLaunchTokenByPaneKey.clear()
  state.childSessionIdsByPaneKey.clear()
  state.dshPaneStateByPaneKey.clear()
  state.hookRootAttempts.clear()
}
