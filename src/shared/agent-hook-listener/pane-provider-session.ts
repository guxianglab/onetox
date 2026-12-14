import type { AgentHookSource } from './transport/agent-hook-relay'
import {
  extractAgentProviderSession,
  type AgentProviderSessionMetadata
} from '../agent-session/lifecycle/agent-session-resume'
import type { HookListenerState } from './listener-state'
import type { AgentHookEventPayload } from './listener-event'
import { isDshSubagentProviderSession } from './providers/dsh/dsh-events'

export function hasSeparateHookSessionAdmission(_source: string | undefined): boolean {
  return false
}

export function readPaneSessionContext(
  state: HookListenerState,
  source: AgentHookSource,
  envelope: { paneKey: string; hookPayloadRecord: Record<string, unknown> },
  eventName: unknown
) {
  const { paneKey, hookPayloadRecord } = envelope
  return {
    providerSession: readPaneProviderSession(state, source, paneKey, hookPayloadRecord, eventName),
    statusAdmissionSession: hasSeparateHookSessionAdmission(source)
      ? extractAgentProviderSession(source, hookPayloadRecord)?.id
      : undefined
  }
}

/** The provider session a hook names for its pane; child agents' hooks never name their own. */
function readPaneProviderSession(
  state: HookListenerState,
  source: AgentHookSource,
  paneKey: string,
  hookPayload: Record<string, unknown>,
  eventName: unknown
): AgentProviderSessionMetadata | null {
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
  return providerSession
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
  _previous: AgentHookEventPayload | undefined,
  _fromHook: boolean,
  _sameTerminalOwner: boolean,
  returningProviderSession: AgentProviderSessionMetadata | undefined
): AgentHookEventPayload {
  if (incoming.providerSession || !returningProviderSession) {
    return incoming
  }
  return { ...incoming, providerSession: returningProviderSession }
}
