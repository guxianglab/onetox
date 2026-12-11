import type { AgentMainAgentStatus } from '../agent-status/lifecycle/main-agent-status'
import type { ParsedAgentStatusPayload } from '../agent-status/contracts/agent-status-types'
import type { AgentHookSource } from './transport/agent-hook-relay'
import { readHostTurnSignals } from './state/agent-hook-turn-end-timing'
import type { AgentHookEventPayload } from './listener-event'
import { readFirstString } from './interactive-tool'
import type { HookListenerState } from './listener-state'
import type { ExtractedPromptText } from './prompt-fields'
import { normalizeOpenCodeFamilyEvent } from './providers/opencode-family/opencode-family-events'
import { normalizeDshEvent } from './providers/dsh/dsh-events'

export type ProviderDispatchResult = {
  payload: ParsedAgentStatusPayload | null
  resolvedPromptText: string
  promptInteractionKey?: string
  hasTranscriptPromptEvidence: boolean
  /** The event the payload was normalized as. */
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
}): ProviderDispatchResult {
  const { state, source, promptText, paneKey, hookPayload, extractedPrompt } = input
  const eventName = input.eventName
  const resolvedPromptText = promptText
  let promptInteractionKey: string | undefined
  const hasTranscriptPromptEvidence = false
  let payload: ParsedAgentStatusPayload | null = null
  state.eventReplyCandidate = undefined

  switch (source) {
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
