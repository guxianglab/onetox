import type { z } from 'zod'
import type { AgentHookSource } from '../../../shared/agent-hook-listener/transport/agent-hook-relay'
import type { AgentHookEventPayload } from '../../../shared/agent-hook-listener/listener-event'
import { normalizeHookEventName } from '../../../shared/agent-hook-listener/provider-event-names'
import { parseAgentHookJson } from '../../../shared/agent-hook-listener/request-body'
import { readAntigravityToolCall } from '../../../shared/agent-hook-listener/providers/antigravity/antigravity-tool-fields'
import type { agentToolAfterHookPayloadSchema } from '../../../shared/plugins/events/plugin-hook-payloads'

const BEFORE_EVENTS = new Set([
  'pre_tool_use',
  'before_tool',
  'pre_tool',
  'pre_tool_call',
  'tool.call'
])
const AFTER_EVENTS = new Set([
  'post_tool_use',
  'post_tool_use_failure',
  'after_tool',
  'post_tool',
  'post_tool_call',
  'tool.result',
  'tool_execution_end'
])

/** The hook event status ingestion accepted; plugins see only calls from the pane's owner. */
export type AgentToolCallOwner = Pick<
  AgentHookEventPayload,
  'paneKey' | 'worktreeId' | 'hookEventName'
>

export type AgentToolCall = {
  phase: 'before' | 'after'
  payload: z.output<typeof agentToolAfterHookPayloadSchema>
}

type ToolFields = { tool?: string; input?: unknown; output?: unknown }

let terminalForPaneKey: ((paneKey: string) => string | null) | null = null

/** Lets tool events name the terminal (`terminal.sendText`'s id) the agent runs in. */
export function setAgentToolHookTerminalResolver(
  resolve: ((paneKey: string) => string | null) | null
): void {
  terminalForPaneKey = resolve
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null
}

function firstString(source: Record<string, unknown>, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim()
    }
  }
  return undefined
}

function firstValue(source: Record<string, unknown>, keys: readonly string[]): unknown {
  return keys.map((key) => source[key]).find((value) => value !== undefined)
}

// Field names follow each provider's status parser (agent-hook-listener/providers/*-tool-fields).
function readToolFields(
  source: AgentHookSource,
  _eventName: string,
  hook: Record<string, unknown>
): ToolFields {
  if (source === 'antigravity') {
    const call = readAntigravityToolCall(hook)
    return {
      tool: call.toolName ?? firstString(hook, ['tool_name', 'toolName', 'tool']),
      input:
        call.toolInputSource !== undefined
          ? call.toolInputSource
          : firstValue(hook, ['tool_input', 'toolInput', 'input', 'args']),
      output: firstValue(hook, [
        'tool_response',
        'toolResponse',
        'tool_result',
        'toolResult',
        'tool_output',
        'output',
        'result',
        'error'
      ])
    }
  }
  return {
    tool: firstString(hook, ['tool_name', 'toolName', 'tool']),
    input: firstValue(hook, ['tool_input', 'toolInput', 'input', 'args']),
    output: firstValue(hook, ['tool_response', 'toolResponse', 'tool_output', 'output'])
  }
}

/** The tool call an accepted hook post reports, across agents' field names; null otherwise. */
export function readAgentToolCall(
  source: AgentHookSource,
  body: unknown,
  owner: AgentToolCallOwner
): AgentToolCall | null {
  const rawPayload = record(body)?.payload
  let hook: Record<string, unknown> | null = null
  try {
    hook = record(typeof rawPayload === 'string' ? parseAgentHookJson(rawPayload) : rawPayload)
  } catch {
    return null
  }
  if (!hook) {
    return null
  }
  const eventName = normalizeHookEventName(owner.hookEventName)
  const phase = BEFORE_EVENTS.has(eventName)
    ? 'before'
    : AFTER_EVENTS.has(eventName)
      ? 'after'
      : null
  const { tool, input, output } = readToolFields(source, eventName, hook)
  const antigravityToolCall = source === 'antigravity' ? record(hook.toolCall) : null
  const rawCallId =
    firstString(hook, [
      'tool_use_id',
      'toolUseId',
      'tool_call_id',
      'toolCallId',
      'call_id',
      'callId'
    ]) ??
    (antigravityToolCall
      ? firstString(antigravityToolCall, ['callId', 'call_id', 'toolCallId', 'tool_call_id', 'id'])
      : undefined)
  const callId =
    rawCallId && rawCallId.length > 256
      ? Buffer.from(rawCallId.slice(0, 256), 'utf8').toString('utf8')
      : rawCallId
  if (!phase || !tool) {
    return null
  }
  const resolvedInput = input
  const terminalId = terminalForPaneKey?.(owner.paneKey) ?? undefined
  return {
    phase,
    payload: {
      agent: source,
      workspaceId: owner.worktreeId ?? null,
      ...(terminalId ? { terminalId } : {}),
      tool: tool.slice(0, 256),
      input: resolvedInput ?? null,
      ...(callId ? { callId } : {}),
      ...(phase === 'after' && output !== undefined ? { output } : {})
    }
  }
}
