import { describe, expect, it } from 'vitest'
import {
  buildNewTabAgentMenuRows,
  type NewTabAgentMenuRow
} from '../agent-launch/picker/agent-launch-picker-rows'
import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import {
  botAgentChoices,
  botHomeOffers,
  botAgentsNotRunnable,
  botNewChatAgents,
  newBotAgent,
  readyBotDefaultAgent,
  type BotAgentMenuModel
} from './bot-agent-choices'

const settled = (
  rows: NewTabAgentMenuRow[],
  detectedIds: string[] | null = rows.map((row) => row.agent)
): BotAgentMenuModel => ({ state: 'settled', rows, detection: { detectedIds } })

describe('botNewChatAgents', () => {
  it('lists nothing while the menu is still learning the host', () => {
    expect(botNewChatAgents({ agent: 'opencode' }, { state: 'loading' })).toEqual([])
  })

  it('lists only the agents enabled here, the bot’s own first', () => {
    const model = settled(
      [
        { kind: 'chat', agent: 'opencode' },
        { kind: 'cli', agent: 'opencode2', chat: true },
        { kind: 'chat-unavailable', agent: 'dsh', reason: 'not-on-host' }
      ],
      ['opencode', 'opencode2', 'dsh']
    )
    expect(botNewChatAgents({ agent: 'opencode2' }, model)).toEqual([
      { agent: 'opencode2' },
      { agent: 'opencode' },
      { agent: 'dsh', unavailable: 'not-on-host' }
    ])
  })

  it('leaves out agents disabled in Agent settings', () => {
    const rows = buildNewTabAgentMenuRows({
      settings: { disabledTuiAgents: ['dsh'] },
      detectedOnHost: ['opencode', 'dsh'],
      chatAgents: ['opencode', 'dsh'],
      hostChatAnswer: () => 'yes',
      chatProgram: () => 'available'
    })
    const agents = botNewChatAgents({ agent: 'opencode' }, settled(rows, ['opencode', 'dsh'])).map(
      (entry) => entry.agent
    )
    expect(agents).toContain('opencode')
    expect(agents).not.toContain('dsh')
  })

  it('falls back to the bot’s own agent when none is enabled', () => {
    const setupOnly = settled([{ kind: 'chat', agent: 'dsh', setup: true }], [])
    expect(botNewChatAgents({ agent: 'opencode' }, setupOnly)).toEqual([
      { agent: 'opencode', unavailable: 'not-installed' }
    ])
    expect(botNewChatAgents({ agent: 'opencode' }, settled([], null))).toEqual([
      { agent: 'opencode', unavailable: 'check-failed' }
    ])
  })
})

it('offers its owner every workspace tab, and this computer’s agents', () => {
  const here = settled([{ kind: 'chat', agent: 'opencode' }])
  expect(botHomeOffers({ agent: 'opencode' }, here, null)).toEqual({
    agents: [{ agent: 'opencode' }],
    workspaceTabs: 'all'
  })
})

it('offers a shared agent its owner’s agents, its own first, and a teammate’s tabs', () => {
  // This computer's own agents don't matter: the chat runs on the owner's.
  const here = settled([{ kind: 'chat', agent: 'opencode' }])
  const ownerAgents = [{ agent: 'opencode' as const }, { agent: 'opencode2' as const }]
  expect(botHomeOffers({ agent: 'opencode2' }, here, { ownerAgents })).toEqual({
    agents: [{ agent: 'opencode2' }, { agent: 'opencode' }],
    workspaceTabs: 'teammate'
  })
  // Until the owner's computer answers, the agent's own.
  expect(botHomeOffers({ agent: 'opencode2' }, here, { ownerAgents: null }).agents).toEqual([
    { agent: 'opencode2' }
  ])
})

describe('botAgentChoices', () => {
  it('never offers an agent the host lacks as the first choice when installed agents are required', () => {
    // A host without installed agents: only chats that would install one first.
    const setupOnly = settled(
      [
        { kind: 'chat', agent: 'opencode', setup: true },
        { kind: 'chat', agent: 'dsh', setup: true }
      ],
      []
    )
    expect(botAgentChoices(setupOnly, undefined, true)).toEqual([])
    const mixed = settled([
      { kind: 'chat', agent: 'opencode', setup: true },
      { kind: 'cli', agent: 'dsh', chat: true }
    ])
    expect(botAgentChoices(mixed, undefined, true)).toEqual(['dsh'])
  })
})

describe('readyBotDefaultAgent', () => {
  it('keeps a ready default, not one whose chat installs it first', () => {
    const model = settled([
      { kind: 'chat', agent: 'opencode' },
      { kind: 'chat', agent: 'dsh', setup: true }
    ])
    const choices = botAgentChoices(model)
    expect(newBotAgent(choices, readyBotDefaultAgent(model, 'dsh'))).toBe('opencode')
    expect(newBotAgent(choices, readyBotDefaultAgent(model, 'opencode'))).toBe('opencode')
    const ready = settled([
      { kind: 'chat', agent: 'opencode' },
      { kind: 'cli', agent: 'dsh', chat: true }
    ])
    expect(newBotAgent(botAgentChoices(ready), readyBotDefaultAgent(ready, 'dsh'))).toBe('dsh')
    // Catalog order, not the order of this list: OpenCode outranks dsh.
    expect(newBotAgent(['dsh', 'opencode'], undefined)).toBe('opencode')
  })

  it('picks an installed agent over higher-priority ones New bot only offers to install', () => {
    const menu = (detectedOnHost: TuiAgent[]): BotAgentMenuModel =>
      settled(
        buildNewTabAgentMenuRows({
          settings: { agentDefaultSurface: 'chat' },
          detectedOnHost,
          chatAgents: ['opencode', 'opencode2', 'dsh'],
          hostChatAnswer: () => 'yes',
          chatProgram: (agent) => (detectedOnHost.includes(agent) ? 'available' : 'missing'),
          offerAgentSetup: true,
          hostPlatform: 'darwin'
        }),
        detectedOnHost
      )
    const dshOnly = menu(['dsh'])
    const choices = botAgentChoices(dshOnly)
    expect(choices).toEqual(['opencode', 'dsh'])
    for (const hostDefault of [undefined, 'opencode', 'dsh']) {
      expect(newBotAgent(choices, readyBotDefaultAgent(dshOnly, hostDefault))).toBe('dsh')
    }
    // With nothing installed, the install-first offers are all there is.
    const none = menu([])
    expect(newBotAgent(botAgentChoices(none), readyBotDefaultAgent(none, undefined))).toBe(
      'opencode'
    )
  })
})

describe('botAgentsNotRunnable', () => {
  it('counts an agent New bot would only install first as not installed, for a card that asks for it', () => {
    const rows = buildNewTabAgentMenuRows({
      settings: { disabledTuiAgents: ['dsh'] },
      detectedOnHost: ['opencode', 'dsh'],
      chatAgents: ['opencode', 'dsh'],
      hostChatAnswer: () => 'yes',
      chatProgram: () => 'available'
    })
    const model = settled(
      [...rows, { kind: 'chat', agent: 'opencode2', setup: true }],
      ['opencode', 'dsh']
    )
    // New bot still offers OpenCode 2 (to install), but a card asking for it can't create it as it is.
    expect(botAgentChoices(model)).toContain('opencode2')
    const missing = botAgentsNotRunnable(model)
    expect(missing.opencode).toBeUndefined()
    expect(missing.opencode2).toBe('not-installed')
    expect(missing.dsh).toBe('off')
  })
})
