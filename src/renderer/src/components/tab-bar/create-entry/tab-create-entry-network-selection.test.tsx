// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ActiveOption } from './tab-create-entry-active-option'
import { useNetworkSafeTabEntrySelection } from './tab-create-entry-network-selection'

const chat = (id: string, label: string): ActiveOption => ({
  kind: 'agent',
  option: { agent: 'opencode', aliases: [], label, id }
})

const select = (activeOptions: ActiveOption[], pinnedOptionId: string | null) =>
  renderHook(() =>
    useNetworkSafeTabEntrySelection({
      activeOptions,
      fileIndexFailed: false,
      fileIndexReady: true,
      forcedSearch: false,
      menuOpen: true,
      pinnedOptionId,
      query: 'chat'
    })
  ).result.current

describe('useNetworkSafeTabEntrySelection', () => {
  const home = chat('bot-chat:home', 'New Home Chat')
  const opencode2 = chat('bot-chat:opencode2', 'New OpenCode 2 Chat')

  it('keeps the bot chat the user picked', () => {
    expect(select([home, opencode2], 'bot-chat:opencode2').selectedActiveOption).toBe(opencode2)
  })

  it('hands Enter to nothing when the picked bot chat drops out', () => {
    // Enter must not fall through to the first row, here a Home Chat reset.
    const selection = select([home], 'bot-chat:opencode2')
    expect(selection.activeSelectedIndex).toBeNull()
    expect(selection.selectedActiveOption).toBeUndefined()
  })

  it('ranks the first row when nothing was picked', () => {
    expect(select([home, opencode2], null).selectedActiveOption).toBe(home)
  })
})
