import type { AgentHookEventPayload } from '../../../shared/agent-hook-listener/listener-event'

export type ClaudePermissionVerdict = { behavior: 'allow' } | { behavior: 'deny'; message: string }

/** Why a hold ended without OneTox's decision: the budget ran out, the hook hung up first, or OneTox quit. */
export type ClaudePermissionHoldEnd = 'budget' | 'hook-gone' | 'quit'

/** One waiting PermissionRequest hook: exactly one reply ever reaches it. */
export type ClaudePermissionHookChannel = {
  /** Writes the hook's only reply; null passes (`{}`). True once the whole reply left for the hook. */
  answer: (verdict: ClaudePermissionVerdict | null) => Promise<boolean>
  /** Runs once if the hold ends before any `answer`. */
  onEnd: (listener: (why: ClaudePermissionHoldEnd) => void) => void
}

export type ClaudePermissionHold = {
  event: AgentHookEventPayload
  /** Claude's own id for the user prompt this request belongs to. */
  promptId: string | undefined
  /** Holds the hook's request open; call only when keeping it. */
  openChannel: () => ClaudePermissionHookChannel
}

/** The runtime's side: keeps a hold it can answer (true); otherwise OneTox answers as it always has. */
export type ClaudePermissionHolds = {
  admit: (hold: ClaudePermissionHold) => boolean
  observe: (event: AgentHookEventPayload) => void
}
