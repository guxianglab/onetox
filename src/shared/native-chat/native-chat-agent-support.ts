import type { TuiAgent } from '../agent-launch/catalog/tui-agent'

export type NativeChatTranscriptAgent = 'opencode'

/** Agents whose transcripts the native chat view can parse and render. */
export const NATIVE_CHAT_SUPPORTED_AGENT_LIST: readonly TuiAgent[] = ['opencode', 'opencode2']

export const NATIVE_CHAT_SUPPORTED_AGENTS: ReadonlySet<string> = new Set(
  NATIVE_CHAT_SUPPORTED_AGENT_LIST
)

export function isNativeChatSupportedAgent(agent: string | null | undefined): boolean {
  return agent != null && NATIVE_CHAT_SUPPORTED_AGENTS.has(agent)
}

export function nativeChatRequiresLocalTranscript(agent: string | null | undefined): boolean {
  return resolveNativeChatTranscriptAgent(agent) === 'opencode'
}

/** Selector TUIs require key steps rather than pasted option labels. */
export function shouldStepNativeChatAskAnswer(agent: string | null | undefined): boolean {
  return resolveNativeChatTranscriptAgent(agent) === 'opencode'
}

export function nativeChatAskRequiresTerminal(_agent: string | null | undefined): boolean {
  return false
}

/** OpenCode confirms an interrupt with a second Escape. */
export function nativeChatStopSendsSecondEscape(agent: string | null | undefined): boolean {
  return resolveNativeChatTranscriptAgent(agent) === 'opencode'
}

export function resolveNativeChatTranscriptAgent(
  agent: string | null | undefined
): NativeChatTranscriptAgent | null {
  if (agent === 'opencode' || agent === 'opencode2') {
    return 'opencode'
  }
  return null
}

export function nativeChatApprovalAcceptKey(agent: string | null | undefined): string {
  return resolveNativeChatTranscriptAgent(agent) === 'opencode' ? '\r' : '1'
}
