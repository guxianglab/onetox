import type { ParsedAgentStatusPayload } from '../../agent-status/contracts/agent-status-types'
import type { AgentHookEventPayload } from '../listener-event'
import type { AgentHookSource } from '../transport/agent-hook-relay'

type TurnlessPost = {
  markers: Pick<AgentHookEventPayload, 'providerSessionOnly' | 'restatesClientRow'>
  placeholder: ParsedAgentStatusPayload | null
}

/** Posts that state no turn still need a payload to cross the transport; their marker tells receivers to discard its turn. */
export function readTurnlessPost(
  _source: AgentHookSource,
  _eventName: unknown,
  _hookPayload: Record<string, unknown>,
  _evidence: { hasProviderSession: boolean; clientMayHoldRow: boolean }
): TurnlessPost {
  return { markers: {}, placeholder: null }
}
