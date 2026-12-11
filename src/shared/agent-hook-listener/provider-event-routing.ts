import type { AgentHookSource } from './transport/agent-hook-relay'
import { isKnownHarnessInjectedUserTurnText } from '../agent-session/journal/harness-injected-user-turns'
import type { ToolSnapshot } from './listener-event'
import type { ExtractedPromptText } from './prompt-fields'
import { extractClaudeToolFields } from './providers/claude/claude-tool-fields'
import { extractCodexToolFields } from './providers/codex/codex-tool-fields'
import { extractAntigravityToolFields } from './providers/antigravity/antigravity-tool-fields'
import { ANTIGRAVITY_TUI_CONVERSATION_EVENT } from './providers/antigravity/antigravity-event-rules'
import { extractOpenCodeToolFields } from './providers/opencode-family/opencode-family-tool-fields'

/** Share provider boundaries with observation stamping; avoid a second event-name list. */
export function isNewTurnEvent(source: AgentHookSource, eventName: unknown): boolean {
  switch (source) {
    case 'claude':
      return eventName === 'SessionStart' || eventName === 'UserPromptSubmit'
    case 'dsh':
      return eventName === 'SessionStart' || eventName === 'UserPromptSubmit'
    case 'codex':
      return eventName === 'SessionStart' || eventName === 'UserPromptSubmit'
    case 'antigravity':
      return eventName === 'PreInvocation' || eventName === ANTIGRAVITY_TUI_CONVERSATION_EVENT
    case 'opencode':
    case 'opencode2':
      return eventName === 'SessionStart'
  }
}

/** Only main-agent turn-end events count; reminders/session events/enrichment merely restate them. */
export function isTurnEndEvent(source: AgentHookSource, eventName: unknown): boolean {
  switch (source) {
    case 'claude':
      return eventName === 'Stop' || eventName === 'StopFailure'
    case 'dsh':
    case 'codex':
    case 'antigravity':
      return eventName === 'Stop'
    case 'opencode':
    case 'opencode2':
      return false
  }
}

export function hasExplicitUserPrompt(
  source: AgentHookSource,
  eventName: unknown,
  extractedPrompt: ExtractedPromptText,
  resolvedPromptText: string,
  _hasTranscriptPromptEvidence = false
): boolean {
  if (
    source === 'antigravity' &&
    isNewTurnEvent(source, eventName) &&
    resolvedPromptText.trim().length > 0
  ) {
    return true
  }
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

export function extractToolFields(
  source: AgentHookSource,
  eventName: unknown,
  hookPayload: Record<string, unknown>,
  _options?: { grokHome?: string }
): ToolSnapshot {
  switch (source) {
    case 'claude':
    case 'dsh':
      return extractClaudeToolFields(eventName, hookPayload)
    case 'codex':
      return extractCodexToolFields(eventName, hookPayload)
    case 'antigravity':
      return extractAntigravityToolFields(eventName, hookPayload)
    case 'opencode':
    case 'opencode2':
      return extractOpenCodeToolFields(eventName, hookPayload)
  }
}
