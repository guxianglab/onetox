import { isOpenCodeNativeTitle } from '../../../../shared/agent-status/title/providers/opencode-terminal-title'
import { memoizeTitleClassification } from '../../../../shared/agent-status/title/terminal-title-classification-memo'
import { detectAgentStatusFromTitle } from '../../../../shared/agent-status/title/agent-title-status'
import type { AgentStatus } from '../../../../shared/agent-status/title/agent-title-core'
import type { RuntimeTerminalWaitBlockedReason } from '../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { TerminalCursorContext } from '../../../../shared/terminal/input/terminal-composer-draft'
import {
  evaluateAgentStateRules,
  hasQuietReadyRules,
  holdsReadyTextToQuiet,
  type AgentStateVerdict
} from '../../agent-state-rules/agent-state-rules-engine'
import { findPromptAnchorIndexes } from '../../agent-state-rules/agent-state-text-anchors'
import { showsIdleTitleAnchor } from '../../agent-state-rules/agent-state-title-anchors'
import { compiledFromActiveAgentStateRules } from '../../agent-state-rules/active-agent-state-rules'
import {
  findTerminalWaitBlockedSignal,
  isSettledAfter,
  isUnblockedAfter
} from '../../agent-state-rules/blocked-text-layer'

// Include OneTox ready titles and agents that state rest in words.
const EXPLICIT_IDLE_TITLE_RE = /(^|\s)(ready|idle|done)(\s|$|[.!?])/i

function computeExplicitIdleStatusFromTitle(title: string): AgentStatus | null {
  const status = detectAgentStatusFromTitle(title)
  // Agent-name launch titles such as Codex YOLO do not prove readiness.
  return status === 'idle' && (EXPLICIT_IDLE_TITLE_RE.test(title) || showsIdleTitleAnchor(title))
    ? 'idle'
    : null
}

/** Polls and repaints repeat unchanged titles; memoize per rule set so reloads invalidate classification. */
const explicitIdleTitleMemo = compiledFromActiveAgentStateRules(() =>
  memoizeTitleClassification(computeExplicitIdleStatusFromTitle)
)

export function detectExplicitIdleStatusFromTitle(title: string): AgentStatus | null {
  return explicitIdleTitleMemo()(title)
}

export function isKnownReadyPromptPreview(preview: string): boolean {
  const normalized = preview.toLowerCase()
  return isUnblockedAfter(normalized, findPromptAnchorIndexes(normalized).ready)
}

/** Codex 0.157 discards input behind its provisional startup header; hold anchors veto ready text. */
export function isKnownReadyPromptSettled(preview: string): boolean {
  const normalized = preview.toLowerCase()
  return isSettledAfter(normalized, findPromptAnchorIndexes(normalized).ready)
}

/** Agent screen refusals also veto shared text. Quiet-only rules settle here only without an output clock; clocked panes use isQuietReadyScreenBody. */
export function isKnownReadyPromptBody(
  waitText: string,
  agent: TuiAgent | null,
  readScreenLines: () => readonly string[] | null,
  hasOutputClock: boolean,
  _readCursor?: (rowsAroundCursor: number) => TerminalCursorContext | null
): boolean {
  // With an output clock, this agent settles only after quiet.
  if (hasOutputClock && holdsReadyTextToQuiet(agent)) {
    return false
  }
  const ruled = evaluateAgentStateRules(agent, {
    readScreenLines,
    readText: () => waitText.toLowerCase(),
    hasOutputClock
  })
  if (ruled !== null) {
    return isStrongIdle(ruled) && (!ruled.requiresQuiet || !hasOutputClock)
  }
  return isKnownReadyPromptSettled(waitText)
}

/** Mid-turn ready screens/text require quiet: only rule-backed quiet-ready agents settle here. */
export function isQuietReadyScreenBody(
  waitText: string,
  agent: TuiAgent | null,
  readScreenLines: () => readonly string[] | null
): boolean {
  if (!hasQuietReadyRules(agent)) {
    return false
  }
  const ruled = evaluateAgentStateRules(agent, {
    readScreenLines,
    readText: () => waitText.toLowerCase()
  })
  return ruled !== null && isStrongIdle(ruled) && ruled.requiresQuiet
}

function isStrongIdle(
  verdict: AgentStateVerdict
): verdict is Extract<AgentStateVerdict, { state: 'idle' }> {
  return verdict.state === 'idle' && verdict.strength === 'strong'
}

export function detectTerminalWaitBlockedReason(
  preview: string
): RuntimeTerminalWaitBlockedReason | null {
  const normalized = preview.toLowerCase()
  return findActionableTerminalWaitBlockedSignal(normalized)?.reason ?? null
}

/** Readiness-only blocked reason: blocking dialogs in the tail or on screen. */
export function detectTuiIdleBlockedReason(
  text: string,
  _agent: TuiAgent | null,
  _screenLines?: readonly string[] | null
): RuntimeTerminalWaitBlockedReason | null {
  return detectTerminalWaitBlockedReason(text)
}

export function findActionableTerminalWaitBlockedSignal(
  normalized: string
): { reason: RuntimeTerminalWaitBlockedReason; index: number } | null {
  const blockedSignal = findTerminalWaitBlockedSignal(normalized)
  if (blockedSignal === null) {
    return null
  }
  const dismissedModalIndex = findDismissedStartupModalIndex(normalized)
  // A later live prompt dismisses the modal even mid-turn; Cursor never titles itself idle.
  return dismissedModalIndex !== null && dismissedModalIndex > blockedSignal.index
    ? null
    : blockedSignal
}

// Live idle/busy prompts supersede startup modals.
function findDismissedStartupModalIndex(normalized: string): number | null {
  return findPromptAnchorIndexes(normalized).live
}

/** Combines tail/screen blocked text, live title, hook and lifecycle timestamps into a permission verdict. */
export function resolveAuthoritativeWaitPermission(
  terminal: {
    waitText: string
    waitBlockedAt: number | null
    title: string | null
    titleStatus: AgentStatus | null
    titleStatusIsLive: boolean
  },
  explicitStatus: { status: AgentStatus; updatedAt: number } | null,
  lifecycle: { status: AgentStatus | null; updatedAt: number } | null | undefined,
  observedOnScreen = false
): RuntimeTerminalWaitBlockedReason | null {
  const blockedByWaitText = detectTerminalWaitBlockedReason(terminal.waitText)
  if (!blockedByWaitText) {
    return null
  }
  const liveTitleClearsBlockedText =
    terminal.titleStatusIsLive &&
    terminal.titleStatus !== null &&
    terminal.titleStatus !== 'permission' &&
    (!observedOnScreen ||
      terminal.titleStatus !== 'idle' ||
      detectExplicitIdleStatusFromTitle(terminal.title ?? '') === 'idle') &&
    !isOpenCodeNativeTitle(terminal.title) &&
    blockedByWaitText !== 'agent-approval-prompt'
  if (liveTitleClearsBlockedText && lifecycle?.status !== terminal.titleStatus) {
    return null
  }
  if (blockedByWaitText === 'agent-approval-prompt') {
    return blockedByWaitText
  }
  const newestPermissionAt = Math.max(
    explicitStatus?.status === 'permission' ? explicitStatus.updatedAt : -1,
    lifecycle?.status === 'permission' ? lifecycle.updatedAt : -1,
    terminal.waitBlockedAt ?? -1
  )
  const newestClearAt = Math.max(
    explicitStatus && explicitStatus.status !== 'permission' ? explicitStatus.updatedAt : -1,
    lifecycle?.status && lifecycle.status !== 'permission' ? lifecycle.updatedAt : -1
  )
  return (observedOnScreen && newestClearAt < 0) ||
    (newestPermissionAt >= 0 && newestPermissionAt >= newestClearAt)
    ? blockedByWaitText
    : null
}
