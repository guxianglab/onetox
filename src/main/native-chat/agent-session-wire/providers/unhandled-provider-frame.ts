import type { AgentJournalPlainStatusItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentJournalTurnScope } from '../../../../shared/agent-session/journal/agent-session-journal-turn-scope'
import {
  boundPayload,
  PROVIDER_FRAME_PAYLOAD_LIMITS,
  type JournalPayloadLimits
} from '../../agent-session-journal/item-lifecycle/journal-payload-bounds'

export type UnhandledProviderFrameJournalItem = {
  body: AgentJournalPlainStatusItem
  turnScope?: AgentJournalTurnScope
  /** Failures/warnings/hook refusals bypass timeline row caps. */
  classification: 'timeline-substantive' | 'error-surface'
}

export type UnhandledProviderFrameJournalItemOptions = {
  /** Translator-only facts decide failure, e.g. whether the user stopped a result. */
  reportsFailure?: boolean
}

function serializeProviderPayload(payload: unknown): string {
  try {
    const serialized = JSON.stringify(payload)
    return serialized === undefined ? String(payload) : serialized
  } catch (error) {
    return `[unserializable payload: ${error instanceof Error ? error.message : String(error)}]`
  }
}

/** Prefer specific human sentences, including one-level warning wrappers. */
const MESSAGE_KEYS = [
  'message',
  'text',
  'warning',
  'detail',
  'description',
  'reason',
  'error'
] as const

function directReadableMessage(payload: unknown): string | null {
  if (typeof payload === 'string') {
    return payload.trim() || null
  }
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return null
  }
  const record = payload as Record<string, unknown>
  for (const key of MESSAGE_KEYS) {
    const value = record[key]
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
  }
  return null
}

export function readableProviderFrameText(payload: unknown): string | null {
  const direct = directReadableMessage(payload)
  if (direct || typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return direct
  }
  const record = payload as Record<string, unknown>
  for (const key of MESSAGE_KEYS) {
    const nested = directReadableMessage(record[key])
    if (nested) {
      return nested
    }
  }
  return null
}

/** Keep readable fallback text whole; clients render only frames carrying a sentence. */
export function unhandledProviderFrameJournalItem(
  provider: string,
  kind: string,
  payload: unknown,
  limits: JournalPayloadLimits = PROVIDER_FRAME_PAYLOAD_LIMITS,
  options: UnhandledProviderFrameJournalItemOptions = {}
): UnhandledProviderFrameJournalItem | null {
  const method = kind.startsWith('notification:') ? kind.slice('notification:'.length) : kind
  // Streaming deltas merge into their item instead of opening a timeline row.
  if (method.toLowerCase().endsWith('delta')) {
    return null
  }
  const classification =
    options.reportsFailure === true ? 'error-surface' : 'timeline-substantive'
  // Lead with the provider sentence; raw opcodes are unreadable protocol noise.
  const serialized = serializeProviderPayload(payload)
  const bounded = boundPayload(serialized, limits)
  const tone = classification === 'error-surface' ? 'error' : undefined
  const message = readableProviderFrameText(payload)
  return {
    body: {
      kind: 'status',
      text: message || `${provider} · ${kind}`,
      ...(tone ? { tone } : {}),
      providerFrame: { provider, kind, payload: bounded }
    },
    classification
  }
}
