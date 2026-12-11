import type {
  AgentChatPermissionChoice,
  AgentChatPermissionMode
} from './agent-chat-permission-mode'
/** The modes one agent's chats offer. */
export type AgentChatPermissionModeSupport = {
  modes: readonly AgentChatPermissionMode[]
}

const CLAUDE_CHAT_PERMISSION_MODES: AgentChatPermissionModeSupport = {
  modes: ['ask', 'accept-edits', 'auto', 'full-access']
}

const CODEX_CHAT_PERMISSION_MODES: AgentChatPermissionModeSupport = {
  modes: ['ask', 'auto', 'full-access']
}

// ACP chats: Orca answers the agent's permission requests yes under Full access, else the person does.
const ACP_CHAT_PERMISSION_MODES: AgentChatPermissionModeSupport = {
  modes: ['ask', 'full-access']
}

/** Every agent that has a native chat. */
export const NATIVE_CHAT_AGENTS = [
  'claude',
  'codex',
  'opencode',
  'opencode2',
  'antigravity',
  'dsh'
] as const

export type NativeChatAgent = (typeof NATIVE_CHAT_AGENTS)[number]

const AGENT_CHAT_PERMISSION_MODES_BY_AGENT: Record<
  NativeChatAgent,
  AgentChatPermissionModeSupport | null
> = {
  claude: CLAUDE_CHAT_PERMISSION_MODES,
  codex: CODEX_CHAT_PERMISSION_MODES,
  opencode: ACP_CHAT_PERMISSION_MODES,
  opencode2: ACP_CHAT_PERMISSION_MODES,
  // AGY offers native Accept edits and Auto modes; full access is a launch flag.
  antigravity: CLAUDE_CHAT_PERMISSION_MODES,
  dsh: ACP_CHAT_PERMISSION_MODES
}

export function isNativeChatAgent(agent: string): agent is NativeChatAgent {
  return NATIVE_CHAT_AGENTS.some((entry) => entry === agent)
}

/** A native chat that asks no approvals, so it always runs with every tool its agent has. */
export function chatAsksNoApprovals(agent: string): boolean {
  return isNativeChatAgent(agent) && AGENT_CHAT_PERMISSION_MODES_BY_AGENT[agent] === null
}

/** The one table of which agents' chats offer which modes; null keeps following Agent Permissions. */
export function agentChatPermissionModes(agent: string): AgentChatPermissionModeSupport | null {
  return isNativeChatAgent(agent) ? AGENT_CHAT_PERMISSION_MODES_BY_AGENT[agent] : null
}

/** The saved choice if this agent offers it; anything else asks, never grants more access. */
export function savedChatPermissionMode(
  support: AgentChatPermissionModeSupport,
  intent: AgentChatPermissionMode
): AgentChatPermissionMode
export function savedChatPermissionMode(
  support: AgentChatPermissionModeSupport,
  intent: unknown
): AgentChatPermissionChoice
export function savedChatPermissionMode(
  support: AgentChatPermissionModeSupport,
  intent: unknown
): AgentChatPermissionChoice {
  if (intent === 'own') {
    return 'own'
  }
  return support.modes.find((mode) => mode === intent) ?? 'ask'
}
