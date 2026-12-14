import type { AgentStatusEntry } from '../../agent-status/contracts/agent-status-types'
import { hookRowAgentPhase } from '../../agent-status/lifecycle/agent-transitions'
import { parseNativeChatApprovalEnvelope } from '../../native-chat/input/approvals/native-chat-approval-envelope'
import { resolveNativeChatTranscriptAgent } from '../../native-chat/native-chat-agent-support'

const ESC = '\x1b'
const ARROW_LEFT = '\x1b[D'
const ARROW_RIGHT = '\x1b[C'

/** The gap between a key's writes; ESC ESC in one write reads as Alt+Esc, not two presses. */
export const AGENT_SMART_KEY_STEP_MS = 120

export type AgentSmartKeyAgent = 'opencode'

export type AgentSmartKeyState = 'working' | 'permission' | 'question' | 'idle'

export type AgentSmartKeyName =
  | 'stop'
  | 'sendNow'
  | 'background'
  | 'mode'
  | 'yes'
  | 'always'
  | 'no'
  | 'cancel'
  | 'history'
  | 'rewind'
  | 'queue'
  | 'edit'
  | 'answer'
  | 'skip'
  | 'confirm'
  | 'reject'

export type AgentSmartKey = {
  readonly id: string
  /** The word on the key; null when the combo itself is the label (digits, arrows). */
  readonly name: AgentSmartKeyName | null
  /** The real keys it presses. */
  readonly combo: string
  /** One terminal write each, AGENT_SMART_KEY_STEP_MS apart. */
  readonly writes: readonly string[]
  /** The prompt's accept key. */
  readonly primary?: true
}

export type AgentSmartKeySet = {
  /** The tab's own agent, e.g. openclaude, for its icon. */
  readonly agentId: string
  readonly state: AgentSmartKeyState
  readonly keys: readonly AgentSmartKey[]
}

type AgentSmartKeyRow = Pick<
  AgentStatusEntry,
  'state' | 'interrupted' | 'mainAgent' | 'interactivePrompt' | 'toolName'
>

const word = (
  name: AgentSmartKeyName,
  combo: string,
  writes: readonly string[],
  primary?: true
): AgentSmartKey => ({ id: name, name, combo, writes, ...(primary ? { primary } : {}) })

const plain = (id: string, combo: string, write: string): AgentSmartKey => ({
  id,
  name: null,
  combo,
  writes: [write]
})

// Never a key that quits the agent, such as Ctrl+C on an empty Codex or OpenCode prompt.
const STATE_KEYS: Record<
  AgentSmartKeyAgent,
  Partial<Record<Exclude<AgentSmartKeyState, 'question'>, readonly AgentSmartKey[]>>
> = {
  opencode: {
    // OpenCode asks for a second Esc before it interrupts.
    working: [word('stop', 'Esc Esc', [ESC, ESC])],
    permission: [
      plain('left', '←', ARROW_LEFT),
      plain('right', '→', ARROW_RIGHT),
      word('confirm', 'Enter', ['\r'], true),
      word('reject', 'Esc', [ESC])
    ]
  }
}

/** The bytes of a working agent's Stop key when one write presses it; null when it has none or
 *  needs paced presses (OpenCode's Esc Esc). */
export function agentTurnStopWrite(_agentId: string | null | undefined): string | null {
  return null
}

function questionKeys(
  _agent: AgentSmartKeyAgent,
  _row: AgentSmartKeyRow
): readonly AgentSmartKey[] | null {
  return null
}

/** The keys for what a terminal agent is doing now, or null when its agent or state isn't known. */
export function resolveAgentSmartKeys(
  agentId: string | null | undefined,
  row: AgentSmartKeyRow | null | undefined
): AgentSmartKeySet | null {
  const transcriptAgent = resolveNativeChatTranscriptAgent(agentId)
  if (!agentId || !row || transcriptAgent !== 'opencode') {
    return null
  }
  const agent: AgentSmartKeyAgent = transcriptAgent
  const withKeys = (
    state: AgentSmartKeyState,
    keys: readonly AgentSmartKey[] | null | undefined
  ): AgentSmartKeySet | null => (keys && keys.length > 0 ? { agentId, state, keys } : null)
  const phase = hookRowAgentPhase(row)
  if (phase === 'working') {
    return withKeys('working', STATE_KEYS[agent].working)
  }
  if (phase !== 'needs-you') {
    return withKeys('idle', STATE_KEYS[agent].idle)
  }
  if (parseNativeChatApprovalEnvelope(row.interactivePrompt, agent)) {
    return withKeys('permission', STATE_KEYS[agent].permission)
  }
  return withKeys('question', questionKeys(agent, row))
}

/** Whether two sets draw the same keys, so a fresh status object doesn't redraw the row. */
export function sameSmartKeySet(a: AgentSmartKeySet | null, b: AgentSmartKeySet | null): boolean {
  return (
    a === b ||
    (a !== null &&
      b !== null &&
      a.agentId === b.agentId &&
      a.state === b.state &&
      a.keys.length === b.keys.length &&
      a.keys.every((key, index) => key.id === b.keys[index]?.id))
  )
}
