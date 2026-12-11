import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { agentSuppressesOscColorQueryReplies } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import { isOscColorQueryReply } from '../../../../shared/terminal/protocol/queries/terminal-query-reply'

export function shouldForwardHeadlessTerminalQueryReply(
  launchAgent: TuiAgent | null | undefined,
  reply: string
): boolean {
  // Grok's XTVERSION-specific rule is gone with the agent.
  if (agentSuppressesOscColorQueryReplies(launchAgent)) {
    return !isOscColorQueryReply(reply)
  }
  return true
}
