import { describe, expect, it } from 'vitest'
import type { Bot } from '../../../../shared/bot-types'
import { findMatchingTabAgentLaunchOptions } from '../tab-bar/create-entry/tab-agent-launch-options'
import { buildBotNewChatSearchOptions } from './bot-new-chat-search-options'

const bot: Bot = {
  id: 'release-helper',
  name: 'Release helper',
  hostId: 'local',
  folder: 'release-helper',
  folderWorkspaceId: 'fw-release-helper',
  agent: 'opencode',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: 'release-helper-chat',
  createdAt: 0,
  updatedAt: 0
}

const options = buildBotNewChatSearchOptions(bot, [
  { agent: 'opencode' },
  { agent: 'opencode2' },
  { agent: 'dsh', unavailable: 'not-on-host' }
])

const search = (query: string): string[] =>
  findMatchingTabAgentLaunchOptions(query, options).map((option) => option.label)

describe('buildBotNewChatSearchOptions', () => {
  it('finds only the side chat on the agent typed', () => {
    expect(search('OpenCode 2')).toEqual(['New OpenCode 2 Chat'])
    // A shared prefix lists every chat it starts a word of, in the list's order.
    expect(search('opencode')).toEqual(['New OpenCode Chat', 'New OpenCode 2 Chat'])
    expect(search('deepseek')).toEqual(['New DeepSeek Harness Chat'])
  })

  it('never matches the Home Chat on the bot’s own agent', () => {
    expect(search('OpenCode')).not.toContain('New Home Chat')
  })

  it('finds the Home Chat by its own name', () => {
    expect(search('home')).toEqual(['New Home Chat'])
    expect(search('new home chat')).toEqual(['New Home Chat'])
  })

  it('lists every chat for a word they share, an unavailable one last', () => {
    expect(search('chat')).toEqual([
      'New Home Chat',
      'New OpenCode Chat',
      'New OpenCode 2 Chat',
      'New DeepSeek Harness Chat'
    ])
  })

  it('finds nothing for a word no chat has', () => {
    expect(search('readme')).toEqual([])
    // One keystroke is too little to pick an agent, as in any other workspace.
    expect(search('o')).toEqual([])
  })

  it('launches through the bot and says why a chat cannot start', () => {
    const [home, opencode, , dsh] = options
    expect(home?.botChat).toEqual({ bot, agent: 'opencode', home: true })
    expect(opencode?.botChat).toEqual({ bot, agent: 'opencode', home: false })
    expect(dsh).toMatchObject({ disabled: true, botChat: { agent: 'dsh', home: false } })
    expect(dsh?.reason).toBeTruthy()
  })
})
