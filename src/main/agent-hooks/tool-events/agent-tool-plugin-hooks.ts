import type { IncomingHttpHeaders, ServerResponse } from 'node:http'
import type { AgentHookSource } from '../../../shared/agent-hook-listener/transport/agent-hook-relay'
import { notifyPluginHook, pluginHookWanted } from '../../plugins/hooks/plugin-hook-dispatch'
import { readAgentToolCall, type AgentToolCallOwner } from './agent-tool-call-reader'

// The OneTox rename renamed this wire header; installs of earlier builds still send the old
// spelling, so the gate reads either.
export const AGENT_TOOL_DECISION_HEADERS: readonly string[] = [
  'x-onetox-hook-decision',
  'x-orca-hook-decision'
]
export const AGENT_TOOL_DECISION_HEADER = AGENT_TOOL_DECISION_HEADERS[0]
export const CLAUDE_PRE_TOOL_USE_DECISION = 'claude-pre-tool-use-v1'

export async function answerAgentToolPluginHooks(
  source: AgentHookSource,
  body: unknown,
  _headers: IncomingHttpHeaders,
  owner: AgentToolCallOwner
): Promise<string | null> {
  const wantsBefore = pluginHookWanted('agent.tool.before')
  if (!wantsBefore && !pluginHookWanted('agent.tool.after')) {
    return null
  }
  const call = readAgentToolCall(source, body, owner)
  if (!call) {
    return null
  }
  if (call.phase === 'after') {
    notifyPluginHook('agent.tool.after', call.payload)
    return null
  }
  if (wantsBefore) {
    notifyPluginHook('agent.tool.before', call.payload)
  }
  return null
}

const TOOL_HOOKS_DISABLED_HEADERS = { 'x-orca-tool-hooks': '0' } as const
const TOOL_HOOKS_ENABLED_HEADERS = { 'x-orca-tool-hooks': '1' } as const

export async function respondAfterAgentToolPluginHooks(
  res: ServerResponse,
  source: AgentHookSource,
  body: unknown,
  headers: IncomingHttpHeaders,
  owner: AgentToolCallOwner | null
): Promise<void> {
  const wantsToolHooks =
    pluginHookWanted('agent.tool.before') || pluginHookWanted('agent.tool.after')
  if (!owner || !wantsToolHooks) {
    res.writeHead(204, wantsToolHooks ? TOOL_HOOKS_ENABLED_HEADERS : TOOL_HOOKS_DISABLED_HEADERS)
    res.end()
    return
  }
  res.socket?.setTimeout(0)
  const answer = await answerAgentToolPluginHooks(source, body, headers, owner)
  if (answer) {
    res.writeHead(200, {
      'x-orca-tool-hooks': '1',
      'content-type': 'application/json'
    })
    res.end(answer)
    return
  }
  res.writeHead(204, TOOL_HOOKS_ENABLED_HEADERS)
  res.end()
}
