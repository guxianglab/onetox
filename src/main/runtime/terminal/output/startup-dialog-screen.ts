import {
  buildNativeChatFolderTrustPrompt,
  buildNativeChatStartupMenuPrompt
} from '../../../../shared/native-chat/input/approvals/native-chat-approval-envelope'
import type { RuntimeTerminalWaitBlockedReason } from '../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { HeadlessEmulator } from '../../../daemon/emulation/headless-emulator'
import { findTerminalWaitBlockedSignal } from '../../agent-state-rules/blocked-text-layer'

// A live dialog ends on its key footer; quoted dialog text in a reply does not.
// Codex's startup trust ends `enter continue · esc back`; its mid-session pickers end `enter confirm · esc back`.
// OMP's setup wizard ends on its default-keybinding row; custom bindings relabel it, so those panes get no card.
const TRUST_DIALOG_FOOTER_RE =
  /^(?:enter to confirm \u00b7 esc to cancel|space to select \u00b7 esc to reject all|enter(?:\/esc)? (?:continue|confirm) \u00b7 (?:esc (?:quit|skip)|ctrl\+c quit)|(?<escBack>enter continue \u00b7 esc back)|up\/down select \u00b7 enter confirm \u00b7 esc skip \u00b7 ctrl\+c exit setup)$/
const TRUST_REASONS: ReadonlySet<RuntimeTerminalWaitBlockedReason> = new Set([
  'agent-trust-workspace',
  'codex-trust-workspace'
])
// Only dialogs that precede a first prompt and end on a key footer; mid-session approvals have their own cards.
const STARTUP_MENU_REASONS: ReadonlySet<RuntimeTerminalWaitBlockedReason> = new Set([
  'agent-update-prompt',
  'agent-hooks-review-prompt',
  'codex-model-migration-prompt',
  'agent-startup-menu-prompt'
])
// Claude's Ink select and its verified menu keys are gone; only the footer regexes below remain.
const TRUST_DIALOG_CHOICE_RE =
  /^(?:[\u276f\u203a]\s*)?(?:\d+\.\s*)?(?:yes, i trust this folder|trust and continue)$/
const TRUST_DIALOG_CHOICE_ROWS = 6
const TRUST_DIALOG_CURSOR_RE = /^[\u276f\u203a]/

function normalizedLines(rows: string[]): string[] {
  return rows.map((line) => line.trim().toLowerCase()).filter(Boolean)
}

/** The startup dialog owning the screen, or null when the screen is anything else. */
export function startupDialogReason(
  emulator: HeadlessEmulator
): RuntimeTerminalWaitBlockedReason | null {
  return dialogReason(normalizedLines(emulator.getVisibleLines()))
}

function dialogReason(lines: string[]): RuntimeTerminalWaitBlockedReason | null {
  if (!TRUST_DIALOG_FOOTER_RE.test(lines.at(-1) ?? '')) {
    return null
  }
  // The live footer is the last line, so the whole grid can be read; a tall dialog's heading sits above the tail window.
  const reason = findTerminalWaitBlockedSignal(lines.join('\n'), { wholeText: true })?.reason
  if (reason && TRUST_REASONS.has(reason)) {
    const choices = lines.slice(-TRUST_DIALOG_CHOICE_ROWS, -1)
    return choices.some((line) => TRUST_DIALOG_CHOICE_RE.test(line)) ? reason : null
  }
  return reason && STARTUP_MENU_REASONS.has(reason) ? reason : null
}

/** Arrow keys from the highlighted row to the target row, then Return. */
function menuKeys(cursor: number, target: number): string {
  const arrow = target > cursor ? '\x1b[B' : '\x1b[A'
  return `${arrow.repeat(Math.abs(target - cursor))}\r`
}

/** The card for the dialog on screen and whether its answers are aimed; null when no dialog owns the screen. */
export function startupDialogPrompt(
  emulator: HeadlessEmulator,
  _agent: TuiAgent
): { prompt: string; aimed: boolean } | null {
  const rows = emulator.getVisibleLines()
  const lines = normalizedLines(rows)
  const reason = dialogReason(lines)
  if (!reason) {
    return null
  }
  if (TRUST_REASONS.has(reason)) {
    const keys = trustChoiceKeys(lines)
    const escBack = TRUST_DIALOG_FOOTER_RE.exec(lines.at(-1) ?? '')?.groups?.escBack !== undefined
    return { prompt: buildNativeChatFolderTrustPrompt(keys, escBack), aimed: keys !== null }
  }
  // Claude's verified startup menu keys are gone: any other startup menu gets a card without answers.
  return { prompt: buildNativeChatStartupMenuPrompt({ choices: [] }), aimed: true }
}

/** Arrow keys from the highlighted choice to the trust choice, then Return; null when the layout is not the known two-choice one. */
function trustChoiceKeys(lines: string[]): string | null {
  const choices = lines.slice(-TRUST_DIALOG_CHOICE_ROWS, -1)
  const cursor = choices.findIndex((line) => TRUST_DIALOG_CURSOR_RE.test(line))
  const trust = choices.findIndex((line) => TRUST_DIALOG_CHOICE_RE.test(line))
  // Rows between the two choices may be wrapped text, not choices, so only adjacent rows are trusted.
  if (cursor === -1 || trust === -1 || Math.abs(trust - cursor) > 1) {
    return null
  }
  return menuKeys(cursor, trust)
}
