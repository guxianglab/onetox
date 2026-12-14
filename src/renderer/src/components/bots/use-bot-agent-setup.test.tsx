// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { BotAgent } from '../../../../shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { useBotAgentSetup } from './use-bot-agent-setup'
import type { BotAgentMenu } from './use-bot-agent-choices'

const settled: Pick<BotAgentMenu, 'choices' | 'defaultAgent'> = {
  choices: ['opencode', 'opencode2'],
  defaultAgent: 'opencode2'
}

it('preselects the host default agent unless an agent is handed in', () => {
  const preselected = renderHook(() => useBotAgentSetup(settled, LOCAL_EXECUTION_HOST_ID))
  expect(preselected.result.current.setup.agent).toBe('opencode2')
  const handed = renderHook(() =>
    useBotAgentSetup(settled, LOCAL_EXECUTION_HOST_ID, { agent: 'opencode' })
  )
  expect(handed.result.current.setup.agent).toBe('opencode')
  // Hand to bot from a workspace whose agents can't be bots keeps the host default.
  const handOver = renderHook(() => useBotAgentSetup(settled, LOCAL_EXECUTION_HOST_ID, undefined))
  expect(handOver.result.current.setup.agent).toBe('opencode2')
})

it('does not change the selection after load when the default agent is ready', () => {
  const seen: BotAgent[] = []
  const loading: Pick<BotAgentMenu, 'choices' | 'defaultAgent'> = {
    choices: [],
    defaultAgent: 'opencode2'
  }
  const hook = renderHook(
    ({ menu }) => {
      const result = useBotAgentSetup(menu, LOCAL_EXECUTION_HOST_ID)
      seen.push(result.setup.agent)
      return result
    },
    { initialProps: { menu: loading } }
  )
  hook.rerender({ menu: settled })
  expect(new Set(seen)).toEqual(new Set(['opencode2']))
  const handed = renderHook(
    ({ menu }) => useBotAgentSetup(menu, LOCAL_EXECUTION_HOST_ID, { agent: 'opencode' }),
    {
      initialProps: { menu: loading }
    }
  )
  expect(handed.result.current.setup.agent).toBe('opencode')
  handed.rerender({ menu: settled })
  expect(handed.result.current.setup.agent).toBe('opencode')
})

it('starts a card’s Edit on its agent, or on the computer’s own with a hint when it can’t run it', () => {
  const asked = renderHook(() =>
    useBotAgentSetup(settled, LOCAL_EXECUTION_HOST_ID, { agent: 'opencode' }, undefined, [
      'opencode',
      'opencode2'
    ])
  )
  expect(asked.result.current.setup.agent).toBe('opencode')
  expect(asked.result.current.initial).toBe('kept')
  // Asked for the computer's default: shown as that agent, not as Chat default.
  const askedDefault = renderHook(() =>
    useBotAgentSetup(settled, LOCAL_EXECUTION_HOST_ID, { agent: 'opencode2' }, undefined, [
      'opencode',
      'opencode2'
    ])
  )
  expect(askedDefault.result.current.chatDefault.chosen).toBe(false)
  // Hand to bot's suggestion is no card's request: its default still reads as Chat default.
  const handed = renderHook(() =>
    useBotAgentSetup(settled, LOCAL_EXECUTION_HOST_ID, { agent: 'opencode2' })
  )
  expect(handed.result.current.chatDefault.chosen).toBe(true)
})

it('marks any agent pick dirty, until reset, so leaving confirms the discard', () => {
  const { result } = renderHook(() => useBotAgentSetup(settled, LOCAL_EXECUTION_HOST_ID))
  expect(result.current.dirty).toBe(false)
  act(() => result.current.setSetup({ agent: 'opencode' }))
  expect(result.current.dirty).toBe(true)
  act(() => result.current.reset())
  expect(result.current.dirty).toBe(false)
  act(() => result.current.chatDefault.onChoose())
  expect(result.current.dirty).toBe(true)
})
