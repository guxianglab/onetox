import type { AgentHookSource } from './transport/agent-hook-relay'
import { isKnownHarnessInjectedUserTurnText } from '../agent-session/journal/harness-injected-user-turns'
import type { ToolSnapshot } from './listener-event'
import type { ExtractedPromptText } from './prompt-fields'
import { deriveInteractivePrompt } from './interactive-tool'
import { extractOpenCodeToolFields } from './providers/opencode-family/opencode-family-tool-fields'
import {
  deriveFallbackToolInputPreview,
  deriveToolInputPreview,
  readString,
  toolUpdate
} from './tool-input-preview'

/** Share provider boundaries with observation stamping; avoid a second event-name list. */
export function isNewTurnEvent(source: AgentHookSource, eventName: unknown): boolean {
  switch (source) {
    case 'dsh':
      return eventName === 'SessionStart' || eventName === 'UserPromptSubmit'
    case 'opencode':
    case 'opencode2':
      return eventName === 'SessionStart'
    default:
      return false
  }
}

/** Only main-agent turn-end events count; reminders/session events/enrichment merely restate them. */
export function isTurnEndEvent(source: AgentHookSource, eventName: unknown): boolean {
  switch (source) {
    case 'dsh':
      return eventName === 'Stop'
    default:
      return false
  }
}

export function hasExplicitUserPrompt(
  source: AgentHookSource,
  eventName: unknown,
  extractedPrompt: ExtractedPromptText,
  _resolvedPromptText: string,
  _hasTranscriptPromptEvidence = false
): boolean {
  if (extractedPrompt.source === 'role_user_text') {
    return (source === 'opencode' || source === 'opencode2') && eventName === 'MessagePart'
  }
  if (extractedPrompt.text.length === 0) {
    return false
  }
  if (isKnownHarnessInjectedUserTurnText(extractedPrompt.text)) {
    return false
  }
  if (extractedPrompt.source === 'message') {
    return false
  }
  if (
    extractedPrompt.source === 'user_prompt' ||
    extractedPrompt.source === 'userPrompt' ||
    extractedPrompt.source === 'user_message'
  ) {
    return isNewTurnEvent(source, eventName)
  }
  return isNewTurnEvent(source, eventName)
}

/** DSH's Claude-shaped bridge reports tools on PreToolUse and PostToolUse. */
function extractDshToolFields(
  eventName: unknown,
  hookPayload: Record<string, unknown>
): ToolSnapshot {
  if (eventName !== 'PreToolUse' && eventName !== 'PostToolUse') {
    return {}
  }
  const toolName = readString(hookPayload, 'tool_name')
  const hasToolInputField = Object.hasOwn(hookPayload, 'tool_input')
  const rawInput = hookPayload.tool_input
  const toolInput = hasToolInputField
    ? (deriveToolInputPreview(toolName, rawInput) ?? deriveFallbackToolInputPreview(rawInput))
    : undefined
  return toolUpdate(
    {
      toolName,
      toolInput,
      interactivePrompt: deriveInteractivePrompt(toolName, rawInput, eventName)
    },
    { hasToolInputField }
  )
}

export function extractToolFields(
  source: AgentHookSource,
  eventName: unknown,
  hookPayload: Record<string, unknown>
): ToolSnapshot {
  switch (source) {
    case 'dsh':
      return extractDshToolFields(eventName, hookPayload)
    case 'opencode':
    case 'opencode2':
      return extractOpenCodeToolFields(eventName, hookPayload)
    default:
      return {}
  }
}
