import type { AgentHookSource } from './transport/agent-hook-relay'
import {
  readClaudeLiveEffort,
  readClaudeLivePermissionMode
} from '../agent-session/lifecycle/resume/provider-session-live-settings'
import {
  extractAgentProviderSession,
  readPathFromKeys,
  type AgentProviderSessionMetadata
} from '../agent-session/lifecycle/agent-session-resume'
import type { HookListenerState } from './listener-state'
import type { AgentHookEventPayload } from './listener-event'
import { isDshSubagentProviderSession } from './providers/dsh/dsh-events'
import { readString } from './tool-input-preview'
import { readFirstTranscriptRecord } from './transcript-reader'
import {
  ANTIGRAVITY_TUI_CONVERSATION_EVENT,
  resolveAntigravityPaneSession
} from './providers/antigravity/antigravity-event-rules'
import {
  antigravityTranscriptReadsPrefetched,
  classifyAndCacheAntigravityTranscriptOrigin,
  prefetchedAntigravityTranscriptOrigin,
  type AntigravityTranscriptOrigin
} from './providers/antigravity/antigravity-transcript-prefetch-scope'

export type { AntigravityTranscriptOrigin }

export function hasSeparateHookSessionAdmission(
  source: string | undefined
): source is 'antigravity' {
  return source === 'antigravity'
}

export function readPaneSessionContext(
  state: HookListenerState,
  source: AgentHookSource,
  envelope: { paneKey: string; hookPayloadRecord: Record<string, unknown> },
  eventName: unknown
) {
  const { paneKey, hookPayloadRecord } = envelope
  const antigravityTranscriptPath =
    source === 'antigravity' && eventName !== ANTIGRAVITY_TUI_CONVERSATION_EVENT
      ? readPathFromKeys(hookPayloadRecord, ['transcriptPath', 'transcript_path'])
      : undefined
  const cachedAntigravityOrigin = antigravityTranscriptPath
    ? state.antigravityTranscriptCache.origins.get(antigravityTranscriptPath)
    : undefined
  const antigravityTranscriptOrigin: AntigravityTranscriptOrigin = !antigravityTranscriptPath
    ? 'unknown'
    : (cachedAntigravityOrigin ??
      (antigravityTranscriptReadsPrefetched()
        ? (prefetchedAntigravityTranscriptOrigin(antigravityTranscriptPath) ?? 'unknown')
        : classifyAndCacheAntigravityTranscriptOrigin(
            state,
            antigravityTranscriptPath,
            readFirstTranscriptRecord(antigravityTranscriptPath)
          )))
  return {
    providerSession: readPaneProviderSession(
      state,
      source,
      paneKey,
      hookPayloadRecord,
      eventName,
      antigravityTranscriptOrigin
    ),
    statusAdmissionSession: hasSeparateHookSessionAdmission(source)
      ? extractAgentProviderSession(source, hookPayloadRecord)?.id
      : undefined,
    antigravityTranscriptOrigin
  }
}

/** The provider session a hook names for its pane; child agents' hooks never name their own. */
function readPaneProviderSession(
  state: HookListenerState,
  source: AgentHookSource,
  paneKey: string,
  hookPayload: Record<string, unknown>,
  eventName: unknown,
  antigravityTranscriptOrigin: AntigravityTranscriptOrigin = 'unknown'
): AgentProviderSessionMetadata | null {
  if (source === 'codex' && readString(hookPayload, 'agent_id')) {
    return null
  }
  const providerSession = extractAgentProviderSession(source, hookPayload)
  if (!providerSession) {
    return null
  }
  if (source === 'dsh') {
    const owner = isDshSubagentProviderSession(state, paneKey, eventName, providerSession)
    if (owner !== undefined) {
      return owner
    }
  }
  if (source === 'antigravity') {
    const resolved = resolveAntigravityPaneSession(
      eventName,
      antigravityTranscriptOrigin,
      providerSession
    )
    if (!resolved || eventName === ANTIGRAVITY_TUI_CONVERSATION_EVENT) {
      return resolved
    }
  }
  const continued = continuedProviderSession(
    state,
    source,
    paneKey,
    providerSession.id,
    hookPayload
  )
  const cwd = readAgentCwd(source, hookPayload, continued)
  const effort =
    source === 'claude' ? readClaudeLiveEffort(hookPayload, continued?.effort) : undefined
  const permissionMode =
    source === 'claude'
      ? readClaudeLivePermissionMode(hookPayload, continued?.permissionMode)
      : undefined
  return {
    ...providerSession,
    ...(cwd ? { cwd } : {}),
    ...(effort ? { effort } : {}),
    ...(permissionMode ? { permissionMode } : {})
  }
}

/** The pane's previous session when this hook continues it; /clear and compact restart Claude in the same process. */
function continuedProviderSession(
  state: HookListenerState,
  source: AgentHookSource,
  paneKey: string,
  sessionId: string,
  hookPayload: Record<string, unknown>
): AgentProviderSessionMetadata | undefined {
  const previous = state.lastStatusByPaneKey.get(paneKey)
  const continues =
    previous?.providerSession?.id === sessionId ||
    (source === 'claude' &&
      hookPayload.hook_event_name === 'SessionStart' &&
      (hookPayload.source === 'clear' || hookPayload.source === 'compact'))
  // Launch seeds and terminal status rows carry Claude's session without a hook `source`.
  const sameAgent =
    previous?.source === source || (source === 'claude' && previous?.source === undefined)
  return sameAgent && continues ? previous?.providerSession : undefined
}

/** The folder the pane's agent started in. Only Claude/Codex hooks report it. */
function readAgentCwd(
  source: AgentHookSource,
  hookPayload: Record<string, unknown>,
  continued: AgentProviderSessionMetadata | undefined
): string | undefined {
  if (source !== 'claude' && source !== 'codex') {
    return undefined
  }
  const reported = readPathFromKeys(hookPayload, ['cwd'])
  if (source === 'codex') {
    return continued?.cwd ?? reported
  }
  if (hookPayload.hook_event_name !== 'SessionStart') {
    return continued?.cwd
  }
  return hookPayload.source === 'startup' || hookPayload.source === 'resume'
    ? (reported ?? continued?.cwd)
    : (continued?.cwd ?? reported)
}

/** A status correlation may reuse an established owner without publishing a new restore locator. */
function readHookStatusSession(incoming: AgentHookEventPayload): string | undefined {
  return (
    incoming.statusAdmissionSession ??
    incoming.providerSession?.id ??
    (hasSeparateHookSessionAdmission(incoming.agentPresence?.agent) &&
    incoming.agentPresence?.agent === incoming.payload.agentType &&
    !incoming.agentPresence?.ended
      ? incoming.agentPresence?.session
      : undefined)
  )
}

/** Older normalized relays retain some event kinds even after losing the raw ancestry fields. */
export function readHookSessionContext<T extends AgentHookEventPayload>(
  incoming: T,
  fromHook: boolean
) {
  const { statusAdmissionSession: _statusAdmissionSession, ...event } = incoming
  const ownershipEvent =
    fromHook && event.agentPresence && hasSeparateHookSessionAdmission(event.agentPresence.agent)
      ? { ...event, agentPresence: { ...event.agentPresence, session: undefined } }
      : event
  return {
    event: ownershipEvent,
    statusAdmissionSession:
      fromHook && hasSeparateHookSessionAdmission(incoming.payload.agentType)
        ? readHookStatusSession(incoming)
        : ownershipEvent.providerSession?.id
  }
}

export function retainHookRootContext(
  incoming: AgentHookEventPayload,
  previous: AgentHookEventPayload | undefined,
  fromHook: boolean,
  sameTerminalOwner: boolean,
  returningProviderSession: AgentProviderSessionMetadata | undefined
): AgentHookEventPayload {
  const previousRoot =
    previous &&
    previous.payload.agentType === incoming.payload.agentType &&
    ((incoming.payload.agentType === 'codex' && incoming.toolAgentId) ||
      (fromHook && incoming.payload.agentType === 'antigravity' && sameTerminalOwner))
      ? previous
      : undefined
  const providerSession =
    !incoming.providerSession && (previousRoot?.providerSession ?? returningProviderSession)
  const modelSource =
    incoming.payload.agentType === 'codex'
      ? previousRoot
      : incoming.payload.agentType === 'claude' &&
          sameTerminalOwner &&
          previous?.payload.agentType === 'claude'
        ? previous
        : undefined
  const model = incoming.payload.model ? undefined : modelSource?.payload.model
  return providerSession || model
    ? {
        ...incoming,
        ...(providerSession ? { providerSession } : {}),
        payload: model ? { ...incoming.payload, model } : incoming.payload
      }
    : incoming
}
