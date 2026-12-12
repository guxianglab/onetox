import { expect, it, vi } from 'vitest'
import { resolveAgentChoiceLayers } from '../choices/agent-choice-layers'
import type * as layers from '../choices/agent-choice-layers'
import {
  AGENT_PICKER_SEARCH_LIMIT,
  searchAgentPickerModels,
  searchAgentPickerSetups
} from './agent-launch-picker-search'
import type { AgentPickerEntry } from './agent-launch-picker'
import type { NewTabAgentMenuRow } from './agent-launch-picker-rows'
import type { TuiAgent } from '../catalog/tui-agent'

vi.mock('../choices/agent-choice-layers', async (actual) => {
  const real = await actual<typeof layers>()
  return { ...real, resolveAgentChoiceLayers: vi.fn(real.resolveAgentChoiceLayers) }
})

it('bounds a named agent search however wide its catalog', () => {
  const entry = (models: number, agent: TuiAgent = 'opencode'): AgentPickerEntry => ({
    agent,
    label: `Wide ${agent}`,
    rows: [],
    surfaces: ['chat'],
    defaultSurface: 'chat',
    terminal: {},
    structured: {},
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      models: Array.from({ length: models }, (_, index) => ({
        id: `${agent}/model-${index}`,
        label: `Model ${index}`,
        isDefault: false,
        efforts: []
      }))
    },
    catalogRead: 'settled'
  })
  expect(searchAgentPickerModels([entry(200)], 'opencode')).toHaveLength(AGENT_PICKER_SEARCH_LIMIT)
  expect(searchAgentPickerModels([entry(2000)], 'opencode')).toHaveLength(AGENT_PICKER_SEARCH_LIMIT)
  // A wide catalog builds only the rows it shows.
  vi.mocked(resolveAgentChoiceLayers).mockClear()
  expect(searchAgentPickerModels([entry(2000)], 'model')).toHaveLength(24)
  expect(vi.mocked(resolveAgentChoiceLayers).mock.calls.length).toBeLessThanOrEqual(
    AGENT_PICKER_SEARCH_LIMIT
  )
  // Two named agents share the rows, so the narrow one isn't crowded out.
  const both = searchAgentPickerModels([entry(2000, 'opencode2'), entry(5, 'opencode')], 'wide')
  expect(both.filter((row) => row.entry.agent === 'opencode')).toHaveLength(5)
  // Every named agent gets a row before any gets a second.
  const three = searchAgentPickerModels(
    [entry(10), entry(10, 'opencode2'), entry(10, 'dsh')],
    'wide',
    4
  )
  expect(new Set(three.map((row) => row.entry.agent)).size).toBe(3)
  // An agent the query matches only by model keeps its row beside a wide named one.
  const byModel: AgentPickerEntry = {
    ...entry(0, 'dsh'),
    label: 'Dsh',
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      models: [{ id: 'dsh/wide-special', label: 'Wide special', isDefault: false, efforts: [] }]
    }
  }
  // A named agent's own matches don't hold slots its list fills anyway.
  const coders: AgentPickerEntry = {
    ...entry(0, 'opencode'),
    label: 'OpenCode',
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      models: [
        ...Array.from({ length: 24 }, (_, i) => `coder-${i}`),
        ...Array.from({ length: 50 }, (_, i) => `llama-${i}`)
      ].map((id) => ({ id, label: id, isDefault: false, efforts: [] }))
    }
  }
  expect(searchAgentPickerModels([coders], 'code')).toHaveLength(AGENT_PICKER_SEARCH_LIMIT)
  // A match past a named agent's capped list still shows.
  const withCodeSpecial = (base: AgentPickerEntry): AgentPickerEntry => ({
    ...base,
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      models: [...Array.from({ length: 60 }, (_, i) => `llama-${i}`), 'code-special'].map((id) => ({
        id,
        label: id,
        isDefault: false,
        efforts: []
      }))
    }
  })
  expect(
    searchAgentPickerModels([withCodeSpecial(coders)], 'code').some(
      (row) => row.model.id === 'code-special'
    )
  ).toBe(true)
  // Past a named agent's share of the rows, and beside a wide named catalog, a match still shows.
  const withModels = (base: AgentPickerEntry, ids: string[]): AgentPickerEntry => ({
    ...base,
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      models: ids.map((id) => ({ id, label: id, isDefault: false, efforts: [] }))
    }
  })
  // An exact model match past the list shows even when the query also names the agent by prefix.
  const wide = withCodeSpecial({ ...entry(0), label: 'OpenCode' })
  expect(
    searchAgentPickerModels([wide], 'code').some((row) => row.model.id === 'code-special')
  ).toBe(true)
  // A model matching only the agent's own name isn't promoted past the list.
  const named = withModels({ ...entry(0), label: 'OpenCode' }, [
    ...Array.from({ length: 60 }, (_, i) => `llama-${i}`),
    'opencode-special'
  ])
  expect(
    searchAgentPickerModels([named], 'opencode').some((row) => row.model.id === 'opencode-special')
  ).toBe(false)
  // One named agent's tied matches don't push out another named agent's match.
  const tied = searchAgentPickerModels(
    [
      withModels(
        { ...entry(0), label: 'OpenCode' },
        Array.from({ length: 60 }, (_, i) => `code-opencode-${i}`)
      ),
      withModels({ ...coders, label: 'OpenCode2' }, [
        ...Array.from({ length: 60 }, (_, i) => `llama-${i}`),
        'code-special'
      ])
    ],
    'code'
  )
  expect(tied.some((row) => row.model.id === 'code-special')).toBe(true)
  const forty = Array.from({ length: 39 }, (_, i) => `model-${i}`)
  const shares = searchAgentPickerModels(
    [
      withModels({ ...coders, label: 'OpenCode' }, [...forty, 'code-special']),
      withModels({ ...entry(0, 'opencode2'), label: 'OpenCode2' }, [...forty, 'model-x'])
    ],
    'code'
  )
  expect(shares.some((row) => row.model.id === 'code-special')).toBe(true)
  const beside = searchAgentPickerModels(
    [
      withModels(
        { ...coders, label: 'OpenCode' },
        Array.from({ length: 60 }, (_, i) => `coder-${i}`)
      ),
      withModels({ ...entry(0, 'dsh'), label: 'Dsh' }, ['code-special'])
    ],
    'code'
  )
  expect(beside.some((row) => row.entry.agent === 'dsh')).toBe(true)
  expect(
    searchAgentPickerModels([entry(2000), byModel], 'wide').some(
      (row) => row.model.label === 'Wide special'
    )
  ).toBe(true)
})

const catalog = (
  agent: TuiAgent,
  label: string,
  ids: string[],
  rows: NewTabAgentMenuRow[] = []
): AgentPickerEntry => ({
  agent,
  label,
  rows,
  surfaces: ['chat'],
  defaultSurface: 'chat',
  terminal: {},
  structured: {},
  catalog: {
    origin: 'probe',
    fetchedAt: 1,
    models: ids.map((id) => ({ id, label: id, isDefault: false, efforts: [] }))
  },
  catalogRead: 'settled'
})
const ids = (count: number, id: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => id(i))
const ready = (agent: TuiAgent): NewTabAgentMenuRow[] => [{ kind: 'cli', agent }]

it("ranks other agents' matches by strength, so an exact word makes the cut", () => {
  const rows = searchAgentPickerModels(
    [
      catalog('opencode', 'OpenCode', [...ids(60, (i) => `llama-${i}`), 'code-special']),
      catalog(
        'dsh',
        'Dsh',
        ids(24, (i) => `coder-${i}`)
      )
    ],
    'code'
  )
  expect(rows).toHaveLength(AGENT_PICKER_SEARCH_LIMIT)
  expect(rows.some((row) => row.model.id === 'code-special')).toBe(true)
})

it("keeps the default agent's tied setups first in the launch menu", () => {
  // Entries arrive default agent first, so OpenCode leads the ties.
  const entries = [
    catalog(
      'opencode',
      'OpenCode',
      ['opus-4-1', 'opus-4-5', 'opus-5-5', 'sonnet-5'],
      ready('opencode')
    ),
    catalog(
      'opencode2',
      'OpenCode2',
      [
        'anthropic/opus-4-1',
        'anthropic/opus-4-5',
        'anthropic/opus-5-5',
        'openrouter/anthropic/opus-5-5'
      ],
      ready('opencode2')
    ),
    catalog('dsh', 'Dsh', ['opus-4.1', 'opus-4.5'], ready('dsh'))
  ]
  expect(
    searchAgentPickerSetups(entries, 'opus').map(({ entry, model }) => `${entry.agent} ${model.id}`)
  ).toEqual([
    'opencode opus-4-1',
    'opencode opus-4-5',
    'opencode opus-5-5',
    'opencode2 anthropic/opus-4-1',
    'opencode2 anthropic/opus-4-5',
    'opencode2 anthropic/opus-5-5',
    'opencode2 openrouter/anthropic/opus-5-5',
    'dsh opus-4.1'
  ])
})
