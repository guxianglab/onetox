// @vitest-environment happy-dom

import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { AgentPickerEntry } from '../../../../../../../shared/agent-launch/picker/agent-launch-picker'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { useAppStore } from '@/store'
import { NativeChatSessionOptionPickers } from './NativeChatSessionOptionPickers'
import { TooltipProvider } from '../../../../ui/tooltip'
import type { NewTabAgentMenuRow } from '../../../../../../../shared/agent-launch/picker/agent-launch-picker-rows'
import type {
  NativeChatHarnessSwitchControl,
  NativeChatHarnessSwitchUnavailable
} from '../structured/use-native-chat-harness-switch'

const release = vi.hoisted(() => ({ on: true }))
vi.mock(
  '../../../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch-release',
  () => ({ isAgentSessionProviderSwitchReleased: () => release.on })
)

const observedRows = vi.hoisted((): { rows: NewTabAgentMenuRow[] } => ({ rows: [] }))
const inventoryAgentsSeen = vi.hoisted((): { agents: string[] } => ({ agents: [] }))
vi.mock('@/lib/agent-session/launch/inventory/useAgentDetectionTarget', () => ({
  useAgentDetectionTargetForWorktree: () => undefined
}))
vi.mock('../../../../agent/launch-menu/use-new-tab-agent-menu-rows', () => ({
  useAgentMenuObservation: () => ({
    model: { state: 'settled' as const, rows: observedRows.rows }
  })
}))
vi.mock('../../../../agent/use-agent-launch-picker-inventory', () => ({
  useAgentLaunchPickerInventory: (_worktreeId: unknown, model: { rows?: NewTabAgentMenuRow[] }) => {
    const rows = model.rows ?? []
    inventoryAgentsSeen.agents = rows.map((row) => row.agent)
    return rows.map((row) => ({
      agent: row.agent,
      label: row.agent === 'opencode' ? 'OpenCode' : 'OpenCode 2',
      rows: [row],
      surfaces: ['chat' as const],
      defaultSurface: 'chat' as const,
      terminal: {},
      structured: {},
      catalog: {
        origin: 'probe' as const,
        fetchedAt: 1,
        models: (row.agent === 'opencode' ? ['Opus 5.5', 'Sonnet 5.5'] : ['GPT-6.2-Sol']).map(
          (id) => ({ id, label: id, isDefault: false, efforts: [] })
        )
      },
      catalogRead: 'settled' as const
    }))
  }
}))

afterEach(() => {
  cleanup()
  release.on = true
  observedRows.rows = []
  inventoryAgentsSeen.agents = []
  useAppStore.setState({ runtimeEnvironments: [], runtimeStatusByEnvironmentId: new Map() })
  vi.restoreAllMocks()
})

const MODELS = { opencode: ['Opus 5.5', 'Sonnet 5.5'], opencode2: ['GPT-6.2-Sol', 'GPT-6.1 Terra'] }
const opt = (
  id: string,
  label: string,
  kind: SessionOptionDescriptor['kind'],
  category?: SessionOptionDescriptor['category']
): SessionOptionDescriptor => ({
  id,
  category,
  label,
  transport: 'agent-session',
  settable: true,
  valueSource: 'reported',
  kind
})
const entry = (
  agent: 'opencode' | 'opencode2',
  label: string,
  extra?: Partial<AgentPickerEntry>
): AgentPickerEntry => ({
  agent,
  label,
  rows: [],
  surfaces: ['chat'],
  defaultSurface: 'chat',
  terminal: {},
  structured: {},
  catalog: {
    origin: 'probe',
    fetchedAt: 1,
    models: MODELS[agent].map((id) => ({ id, label: id, isDefault: false, efforts: [] }))
  },
  catalogRead: 'settled',
  ...extra
})

const ENTRIES = [entry('opencode', 'OpenCode'), entry('opencode2', 'OpenCode 2')]
const LIVE: SessionOptionDescriptor[] = [
  opt(
    'model',
    'Model',
    {
      type: 'select',
      currentValue: 'Sonnet 5.5',
      choices: MODELS.opencode.map((value) => ({ value, label: value }))
    },
    'model'
  )
]
const EFFORT_FAST: SessionOptionDescriptor[] = [
  opt(
    'effort',
    'Effort',
    {
      type: 'select',
      currentValue: 'medium',
      choices: [
        { value: 'medium', label: 'Medium' },
        { value: 'xhigh', label: 'Extra high' }
      ]
    },
    'thought_level'
  ),
  opt('fastMode', 'Fast mode', { type: 'boolean', currentValue: true })
]

function Harness({
  onSwitch = vi.fn(),
  onSwitchWithLabel,
  onSet = vi.fn(),
  entries = ENTRIES,
  snapshot = LIVE,
  initialPick = null,
  unavailable,
  defaultOpen = true
}: {
  onSwitch?: (agent: string, options?: Readonly<Record<string, string>>) => void
  onSwitchWithLabel?: (
    agent: string,
    options?: Readonly<Record<string, string>>,
    modelLabel?: string
  ) => void
  onSet?: (id: string, value: unknown) => void
  entries?: AgentPickerEntry[] | null
  snapshot?: SessionOptionDescriptor[]
  initialPick?: NativeChatHarnessSwitchControl['pendingSwitch']
  unavailable?: NativeChatHarnessSwitchUnavailable
  defaultOpen?: boolean
}) {
  const [pick, setPick] = useState(initialPick)
  const [targetModelLabel, setTargetModelLabel] = useState<string | undefined>(undefined)
  const surface: SessionOptionsSurface = {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    setOption: async (id, value) => (onSet(id, value), { ok: true, snapshot }),
    invokeAction: async () => ({ ok: true, snapshot })
  }
  const pickedOptions =
    pick && (pick.model || pick.effort)
      ? { ...(pick.model && { model: pick.model }), ...(pick.effort && { effort: pick.effort }) }
      : undefined
  const harnessSwitch: NativeChatHarnessSwitchControl = {
    activeAgent: 'opencode',
    selectedAgent: pick?.agent ?? 'opencode',
    pendingSwitch: pick,
    ...(targetModelLabel ? { targetModelLabel } : {}),
    pickedTargetSelection: pick
      ? { agent: pick.agent, ...(pickedOptions && { options: pickedOptions }) }
      : undefined,
    switching: false,
    ...(entries ? { entries } : {}),
    ...(unavailable ? { unavailable } : {}),
    switchTo: async (agent, options, modelLabel) => {
      onSwitch(agent, options)
      onSwitchWithLabel?.(agent, options, modelLabel)
      setTargetModelLabel(agent === 'opencode' ? undefined : modelLabel)
      setPick(
        agent === 'opencode'
          ? null
          : {
              agent,
              ...(options?.model ? { model: options.model } : {}),
              ...(options?.effort ? { effort: options.effort } : {})
            }
      )
      return true
    }
  }
  return (
    <TooltipProvider>
      <NativeChatSessionOptionPickers
        surface={surface}
        snapshot={snapshot}
        isWorking={false}
        harnessSwitch={harnessSwitch}
        defaultOpen={defaultOpen}
      />
    </TooltipProvider>
  )
}

const search = () => document.querySelector<HTMLInputElement>('[cmdk-input]')!

it('keeps the switching-off in-chat picker and trigger identical to main', () => {
  release.on = false
  const onSwitch = vi.fn()
  render(<Harness onSwitch={onSwitch} snapshot={[...LIVE, ...EFFORT_FAST]} />)
  expect(document.querySelector('[data-agent-launch-picker]')).toBeNull()
  expect(screen.queryByRole('tab')).toBeNull()
  expect(screen.getByRole('option', { name: /Sonnet 5\.5/ })).toBeTruthy()
  const trigger = screen.getByRole('button', {
    name: 'Model Sonnet 5.5 · Medium, Effort Med · Fast'
  })
  expect(trigger.querySelector('[data-agent-icon]')).toBeNull()
  expect(trigger.getAttribute('aria-description')).toBeNull()
  expect(trigger.querySelector('[data-composer-label]')?.textContent).toBe('Sonnet 5.5Med · Fast')
  expect(onSwitch).not.toHaveBeenCalled()
})

it('keeps the 216px whole-row list intact with a catalog warning across search and pending states', async () => {
  const listPx = () => {
    const row = document.querySelector<HTMLElement>('[data-agent-launch-setup]')?.parentElement
      ?.parentElement
    const px = Number(/^(\d+)px$/.exec(row?.style.height ?? '')?.[1])
    return px === 216 && px % 36 === 0 ? 'whole-216' : `cut ${row?.style.height}`
  }
  const warned = entry('opencode', 'OpenCode', {
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      unavailable: { reason: 'agentCommandNotRunnable' },
      models: MODELS.opencode.map((id) => ({ id, label: id, isDefault: false, efforts: [] }))
    }
  })
  render(<Harness entries={[warned, entry('opencode2', 'OpenCode 2')]} />)
  expect(document.querySelector('[data-slot="command-list"] [role="status"]')).toBeNull()
  const states = [listPx()]
  await act(async () => fireEvent.change(search(), { target: { value: 'GPT' } }))
  states.push(listPx())
  await act(async () => fireEvent.change(search(), { target: { value: '' } }))
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'OpenCode 2' })))
  states.push(listPx())
  await act(async () => fireEvent.change(search(), { target: { value: 'GPT' } }))
  states.push(listPx())
  expect(states).toEqual(['whole-216', 'whole-216', 'whole-216', 'whole-216'])
})

it('labels the switching trigger with 12px icon, WCAG accessible name, and aria-description', () => {
  render(<Harness snapshot={[...LIVE, ...EFFORT_FAST]} />)
  const trigger = screen.getByRole('button', { name: 'Sonnet 5.5 Med Fast, OpenCode' })
  const label = trigger.querySelector('[data-composer-label]')!
  const icon = label.querySelector('[data-agent-icon="opencode"]')
  expect(icon?.getAttribute('aria-hidden')).toBe('true')
  expect(icon?.querySelector('svg')?.getAttribute('width')).toBe('12')
  expect(label.textContent).toBe('Sonnet 5.5Med Fast')
  expect(trigger.getAttribute('aria-description')).toBe('Medium')

  cleanup()
  render(<Harness initialPick={{ agent: 'opencode2', model: 'GPT-6.2-Sol', effort: 'xhigh' }} />)
  expect(
    screen
      .getByRole('button', { name: 'GPT-6.2-Sol XHigh, OpenCode 2' })
      .getAttribute('aria-description')
  ).toBe('Extra high. Switches to OpenCode 2 for your next message')

  cleanup()
  render(<Harness initialPick={{ agent: 'opencode2', model: 'GPT-6.2-Sol', effort: 'default' }} />)
  expect(screen.getByRole('button', { name: 'GPT-6.2-Sol, OpenCode 2' })).toBeTruthy()
})

it('browses on a rail click and switches on the next message for a searched model pick without live writes', async () => {
  const onSwitch = vi.fn()
  const onSet = vi.fn()
  render(<Harness onSwitch={onSwitch} onSet={onSet} />)
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'OpenCode 2' })))
  expect(onSwitch).not.toHaveBeenCalled()
  await act(async () => fireEvent.change(search(), { target: { value: 'GPT-6.1 Terra' } }))
  await act(async () => fireEvent.keyDown(search(), { key: 'Enter' }))
  expect(onSwitch).toHaveBeenLastCalledWith('opencode2', { model: 'GPT-6.1 Terra' })
  expect(onSet).not.toHaveBeenCalled()
  expect(document.querySelector('[data-agent-launch-picker]')).toBeNull()
})

it('shows the pending switch footer and clears it on Cancel', async () => {
  const onSwitch = vi.fn()
  render(<Harness onSwitch={onSwitch} />)
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'OpenCode 2' })))
  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'GPT-6.2-Sol' })))
  expect(screen.getByRole('status').textContent).toContain('OpenCode 2')
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })))
  expect(onSwitch).toHaveBeenLastCalledWith('opencode', undefined)
  expect(screen.queryByRole('status')).toBeNull()
})

const opencode2SettledEntry = (extra?: Partial<AgentPickerEntry>): AgentPickerEntry =>
  entry('opencode2', 'OpenCode 2', {
    coherentCatalog: true,
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      listingNamesConfiguredModel: true,
      models: [
        {
          id: 'gpt-6.1-sol',
          label: 'GPT-6.1-Sol',
          isDefault: true,
          defaultEffort: 'xhigh',
          efforts: [
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'xhigh', label: 'Extra high' }
          ]
        },
        {
          id: 'gpt-6.1-terra',
          label: 'GPT-6.1 Terra',
          isDefault: false,
          defaultEffort: 'medium',
          efforts: [
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' }
          ]
        }
      ]
    },
    catalogRead: 'settled',
    ...extra
  })

it('browses on rail click without staging, then stages model and shown effort on model click', async () => {
  const onSwitchWithLabel = vi.fn()
  render(
    <Harness
      onSwitchWithLabel={onSwitchWithLabel}
      entries={[entry('opencode', 'OpenCode'), opencode2SettledEntry()]}
    />
  )
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'OpenCode 2' })))
  expect(onSwitchWithLabel).not.toHaveBeenCalled()
  expect(document.querySelector('[data-agent-launch-setup] [data-current="true"]')).toBeNull()
  const footer = document.querySelector<HTMLElement>(
    '[data-agent-launch-picker] > [data-agent-launch-setup] > div:last-child'
  )
  expect(footer?.className).toContain('h-[38px]')
  expect(footer?.childElementCount).toBe(0)
  expect(screen.queryByRole('slider')).toBeNull()
  expect(screen.getByRole('button', { name: 'Sonnet 5.5, OpenCode' })).toBeTruthy()

  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'GPT-6.1-Sol' })))
  // The staged pick names the agent by id and stages the model only: the shown effort rides
  // the model choice, not the switch.
  expect(onSwitchWithLabel).toHaveBeenLastCalledWith(
    'opencode2',
    { model: 'gpt-6.1-sol' },
    'GPT-6.1-Sol'
  )
  expect(screen.getByRole('button', { name: 'GPT-6.1-Sol, OpenCode 2' })).toBeTruthy()
  expect(screen.getByRole('option', { name: 'GPT-6.1-Sol' }).getAttribute('data-current')).toBe(
    'true'
  )
  expect(footer?.childElementCount).toBeGreaterThan(0)
})

it('commits a browsed agent configured unlisted model on click', async () => {
  const onSwitchWithLabel = vi.fn()
  render(
    <Harness
      onSwitchWithLabel={onSwitchWithLabel}
      entries={[
        entry('opencode', 'OpenCode'),
        opencode2SettledEntry({ structured: { model: 'gpt-custom-unlisted' } })
      ]}
    />
  )
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'OpenCode 2' })))
  expect(onSwitchWithLabel).not.toHaveBeenCalled()
  const unlisted = screen.getByRole('option', { name: 'gpt-custom-unlisted' })
  expect(unlisted.getAttribute('data-current')).toBe('false')

  await act(async () => fireEvent.click(unlisted))
  expect(onSwitchWithLabel).toHaveBeenLastCalledWith(
    'opencode2',
    { model: 'gpt-custom-unlisted' },
    undefined
  )
  expect(screen.getByRole('button', { name: 'gpt-custom-unlisted, OpenCode 2' })).toBeTruthy()
  expect(
    screen.getByRole('option', { name: 'gpt-custom-unlisted' }).getAttribute('data-current')
  ).toBe('true')
})

it('marks the empty-catalog default row current only when no explicit model is selected', async () => {
  const emptyCatalog: AgentPickerEntry['catalog'] = {
    origin: 'probe',
    fetchedAt: 1,
    listingNamesConfiguredModel: true,
    models: []
  }

  render(
    <Harness
      entries={[
        entry('opencode', 'OpenCode'),
        opencode2SettledEntry({
          catalog: emptyCatalog,
          structured: { model: 'gpt-custom-unlisted' }
        })
      ]}
    />
  )
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'OpenCode 2' })))
  await act(async () =>
    fireEvent.click(screen.getByRole('option', { name: 'gpt-custom-unlisted' }))
  )
  expect(
    screen.getByRole('option', { name: 'gpt-custom-unlisted' }).getAttribute('data-current')
  ).toBe('true')
  expect(
    screen.getByRole('option', { name: 'OpenCode 2 default' }).getAttribute('data-current')
  ).toBe('false')
  expect(document.querySelectorAll('[data-agent-launch-setup] [data-current="true"]')).toHaveLength(
    1
  )

  cleanup()
  render(
    <Harness
      entries={[entry('opencode', 'OpenCode'), opencode2SettledEntry({ catalog: emptyCatalog })]}
    />
  )
  await act(async () => fireEvent.click(screen.getByRole('tab', { name: 'OpenCode 2' })))
  expect(
    screen.getByRole('option', { name: 'OpenCode 2 default' }).getAttribute('data-current')
  ).toBe('false')
  await act(async () => fireEvent.click(screen.getByRole('option', { name: 'OpenCode 2 default' })))
  expect(
    screen.getByRole('option', { name: 'OpenCode 2 default' }).getAttribute('data-current')
  ).toBe('true')
  expect(document.querySelectorAll('[data-agent-launch-setup] [data-current="true"]')).toHaveLength(
    1
  )
})
