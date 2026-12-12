import { describe, expect, it } from 'vitest'
import type { AgentChatPermissionChoice } from './agent-chat-permission-mode'
import {
  NATIVE_CHAT_AGENTS,
  agentChatPermissionModes,
  savedChatPermissionMode,
  type NativeChatAgent
} from './agent-chat-permission-support'

const ALL_CHOICES = [
  'ask',
  'accept-edits',
  'auto',
  'full-access',
  'own'
] as const satisfies readonly AgentChatPermissionChoice[]

const FALLBACKS: Partial<
  Record<NativeChatAgent, Partial<Record<AgentChatPermissionChoice, AgentChatPermissionChoice>>>
> = {
  opencode: { 'accept-edits': 'ask', auto: 'ask' },
  opencode2: { 'accept-edits': 'ask', auto: 'ask' },
  dsh: { 'accept-edits': 'ask', auto: 'ask' }
}

describe('savedChatPermissionMode', () => {
  it('keeps every supported mode including full-access across all native chat agents and falls back only unsupported modes to ask', () => {
    const agentsWithModes: NativeChatAgent[] = []
    const agentsWithoutModes: NativeChatAgent[] = []

    for (const agent of NATIVE_CHAT_AGENTS) {
      const support = agentChatPermissionModes(agent)
      if (!support) {
        agentsWithoutModes.push(agent)
        continue
      }
      agentsWithModes.push(agent)
      for (const choice of ALL_CHOICES) {
        const expected = FALLBACKS[agent]?.[choice] ?? choice
        expect(savedChatPermissionMode(support, choice), `${agent} <- ${choice}`).toBe(expected)
      }
    }

    expect(agentsWithModes).toHaveLength(3)
    expect(agentsWithoutModes).toEqual([])
  })
})
