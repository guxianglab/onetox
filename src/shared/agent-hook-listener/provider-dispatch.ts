import type { AgentMainAgentStatus } from '../agent-status/lifecycle/main-agent-status'
import type { ParsedAgentStatusPayload } from '../agent-status/contracts/agent-status-types'
import type { AgentHookSource } from './transport/agent-hook-relay'
import { readHostTurnSignals } from './state/agent-hook-turn-end-timing'
import type { AgentHookEventPayload } from './listener-event'
import { readFirstString } from './interactive-tool'
import type { HookListenerState } from './listener-state'
import type { ExtractedPromptText } from './prompt-fields'
import { isNewTurnEvent } from './provider-event-routing'
import type { AntigravityTranscriptOrigin } from './pane-provider-session'
import { normalizeAntigravityEvent } from './providers/antigravity/antigravity-events'
import { normalizeClaudeEvent } from './providers/claude/claude-events'
import { normalizeCodexEvent } from './providers/codex/codex-events'
import { codexHookEventForEndedTurn } from './providers/codex/codex-ended-turn-event'
import { codexHookEventForEphemeralThread } from './providers/codex/codex-ephemeral-threads'
import { normalizeOpenCodeFamilyEvent } from './providers/opencode-family/opencode-family-events'
import { normalizeDshEvent } from './providers/dsh/dsh-events'

export type ProviderDispatchResult = {
  payload: ParsedAgentStatusPayload | null
  resolvedPromptText: string
  promptInteractionKey?: string
  hasTranscriptPromptEvidence: boolean
  /** The event the payload was normalized as, which a provider may restate (Codex ended turns). */
  eventName: unknown
  hostTurnSignals: Pick<AgentHookEventPayload, 'stopHookActive' | 'nativeTurnKey'>
  /** Full reply text this hook carried, outside the cached tool snapshot; refreshes carry none. */
  replyCandidate: string | undefined
}

/** Provider routing with provider-specific transcript locality and attribution. */
export function normalizeProviderEvent(input: {
  state: HookListenerState
  source: AgentHookSource
  eventName: unknown
  promptText: string
  paneKey: string
  hookPayload: Record<string, unknown>
  envelope: Record<string, unknown>
  extractedPrompt: ExtractedPromptText
  previousOpenCodeMainAgent?: AgentMainAgentStatus
  /** A new Claude prompt_id opened the turn on this event. */
  opensTurn?: boolean
  /** First-record transcript classification from readPaneSessionContext for Antigravity hooks. */
  antigravityTranscriptOrigin?: AntigravityTranscriptOrigin
}): ProviderDispatchResult {
  const { state, source, promptText, paneKey, hookPayload, extractedPrompt } = input
  // Ephemeral side chats share the pane but must not replace its recorded main turn.
  const codexEventName =
    source === 'codex'
      ? codexHookEventForEphemeralThread(state, paneKey, input.eventName, hookPayload)
      : undefined
  const eventName =
    source !== 'codex'
      ? input.eventName
      : codexEventName === undefined
        ? undefined
        : codexHookEventForEndedTurn(state, paneKey, codexEventName, hookPayload)
  let resolvedPromptText = promptText
  let promptInteractionKey: string | undefined
  const hasTranscriptPromptEvidence = false
  let payload: ParsedAgentStatusPayload | null = null
  state.eventReplyCandidate = undefined

  switch (source) {
    case 'claude':
      payload = normalizeClaudeEvent(
        state,
        eventName,
        promptText,
        paneKey,
        hookPayload,
        input.opensTurn
      )
      break
    case 'codex':
      payload = normalizeCodexEvent(
        state,
        eventName,
        promptText,
        paneKey,
        hookPayload,
        input.eventName
      )
      break
    case 'antigravity':
      payload = normalizeAntigravityEvent(
        state,
        eventName,
        promptText,
        paneKey,
        hookPayload,
        input.antigravityTranscriptOrigin
      )
      if (payload && isNewTurnEvent('antigravity', eventName)) {
        resolvedPromptText = promptText || payload.prompt
      }
      break
    case 'opencode':
    case 'opencode2': {
      if (extractedPrompt.source === 'role_user_text') {
        const messageId = readFirstString(hookPayload, ['messageID', 'messageId', 'message_id'])
        promptInteractionKey = messageId ? `${source}-message-${messageId}` : undefined
      }
      payload = normalizeOpenCodeFamilyEvent(
        source,
        state,
        eventName,
        promptText,
        paneKey,
        hookPayload,
        input.previousOpenCodeMainAgent
      )
      break
    }
    case 'dsh':
      payload = normalizeDshEvent(state, eventName, promptText, paneKey, hookPayload)
      break
    default:
      payload = null
      break
  }
  const replyCandidate = state.eventReplyCandidate
  state.eventReplyCandidate = undefined

  return {
    payload,
    resolvedPromptText,
    promptInteractionKey,
    hasTranscriptPromptEvidence,
    eventName,
    hostTurnSignals: readHostTurnSignals(source, hookPayload, promptInteractionKey),
    replyCandidate
  }
}
