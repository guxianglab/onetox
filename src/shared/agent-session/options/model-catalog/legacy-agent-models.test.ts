import { describe, expect, it } from 'vitest'
import { modelPickerSections } from './legacy-agent-models'
import { searchAgentPickerModels } from '../../../agent-launch/picker/agent-launch-picker-search'
import type { AgentPickerEntry } from '../../../agent-launch/picker/agent-launch-picker'
import { nativeChatSessionOptionDescriptors } from '../../../native-chat/input/session-options/native-chat-session-option-snapshot'
import { getAgentSessionOptionLaunchCatalog } from '../agent-session-option-catalog'

const CLAUDE_MODELS = [
  { id: 'claude-opus-5-5', resolvedModel: 'claude-opus-5-5', isDefault: true },
  { id: 'opus', resolvedModel: 'claude-opus-5-5' },
  { id: 'opusplan', resolvedModel: 'claude-opus-5-5' },
  { id: 'claude-sonnet-4-5', resolvedModel: 'claude-sonnet-4-5' }
] as const

const CODEX_MODELS = [
  { id: 'gpt-6-sol' },
  { id: 'gpt-6.2-sol', isDefault: true },
  { id: 'gpt-5-mini' }
] as const

describe('modelPickerSections', () => {
  it('hides covered aliases unless current, folds legacy rows while browsing, and expands them on demand', () => {
    const collapsed = modelPickerSections({
      agent: 'claude',
      models: CLAUDE_MODELS,
      current: 'claude-opus-5-5',
      expanded: false
    })
    expect(collapsed.rows.map((row) => row.id)).toEqual(['claude-opus-5-5', 'claude-sonnet-4-5'])
    expect(collapsed.legacy).toEqual({ rows: [], count: 1 })

    const expanded = modelPickerSections({
      agent: 'claude',
      models: CLAUDE_MODELS,
      current: 'opus',
      expanded: true
    })
    expect(expanded.rows.map((row) => row.id)).toEqual([
      'claude-opus-5-5',
      'opus',
      'claude-sonnet-4-5'
    ])
    expect(expanded.legacy?.count).toBe(1)
    expect(expanded.legacy?.rows.map((row) => ({ id: row.id, legacy: row.legacy }))).toEqual([
      { id: 'opusplan', legacy: true }
    ])
  })

  it('orders legacy rows last with legacy: true and drops the fold when searching', () => {
    const searched = modelPickerSections({
      agent: 'codex',
      models: CODEX_MODELS,
      query: 'gpt',
      expanded: false
    })
    expect(searched.legacy).toBeNull()
    expect(searched.rows.map((row) => ({ id: row.id, legacy: row.legacy }))).toEqual([
      { id: 'gpt-6.2-sol', legacy: undefined },
      { id: 'gpt-6-sol', legacy: true },
      { id: 'gpt-5-mini', legacy: true }
    ])
  })

  it('never folds a Codex model newer than the oldest one it keeps', () => {
    // Codex's own model/list order; new launches carry no configured default.
    const listed = [
      'gpt-6.2-sol',
      'gpt-6.2-astra',
      'gpt-6.1-terra',
      'gpt-6.1-sol',
      'gpt-6-astra',
      'gpt-6-sol',
      'gpt-6-luna',
      'gpt-5.6-luna'
    ].map((id) => ({ id }))
    const sections = modelPickerSections({ agent: 'codex', models: listed, expanded: true })
    expect(sections.rows.map((row) => row.id)).toEqual([
      'gpt-6.2-sol',
      'gpt-6.2-astra',
      'gpt-6.1-terra',
      'gpt-6.1-sol',
      'gpt-6-luna'
    ])
    expect(sections.legacy?.rows.map((row) => row.id)).toEqual([
      'gpt-6-astra',
      'gpt-6-sol',
      'gpt-5.6-luna'
    ])
  })

  it('agrees between raw agent classification and pre-classified picker choices', () => {
    const raw = modelPickerSections({
      agent: 'codex',
      models: CODEX_MODELS,
      query: 'gpt'
    })
    const preclassified = modelPickerSections({
      models: [
        { value: 'gpt-6-sol', legacy: true as const },
        { value: 'gpt-6.2-sol' },
        { value: 'gpt-5-mini', isLegacy: true as const }
      ],
      query: 'gpt'
    })
    expect(preclassified.rows.map((row) => ({ id: row.value, legacy: row.legacy }))).toEqual(
      raw.rows.map((row) => ({ id: row.id, legacy: row.legacy }))
    )
    expect(preclassified.legacy).toBeNull()
  })

  it('counts collapsed legacy rows without cloning them', () => {
    let labelReads = 0
    const collapsedLegacy = {
      id: 'gpt-6-sol',
      isLegacy: true as const,
      get label() {
        labelReads += 1
        return 'GPT 6 Sol'
      }
    }
    const collapsed = modelPickerSections({
      models: [{ id: 'gpt-6.2-sol', label: 'GPT 6.2 Sol' }, collapsedLegacy],
      expanded: false
    })
    expect(collapsed.legacy).toEqual({ rows: [], count: 1 })
    expect(labelReads).toBe(0)

    const expanded = modelPickerSections({
      models: [{ id: 'gpt-6.2-sol', label: 'GPT 6.2 Sol' }, collapsedLegacy],
      expanded: true
    })
    expect(expanded.legacy?.rows).toHaveLength(1)
    expect(labelReads).toBe(1)
  })

  it('produces the same searched order across modelPickerSections and the native chat snapshot', () => {
    const interleaved = [
      { id: 'gpt-6.2-sol', label: 'GPT-6.2-Sol', isDefault: true, efforts: [] },
      { id: 'gpt-6-sol', label: 'GPT-6-Sol', isDefault: false, efforts: [] },
      { id: 'gpt-6-luna', label: 'GPT-6-Luna', isDefault: false, efforts: [] },
      { id: 'gpt-5.6-sol', label: 'GPT-5.6-Sol', isDefault: false, efforts: [] }
    ]
    const expectedOrder = ['gpt-6.2-sol', 'gpt-6-luna', 'gpt-6-sol', 'gpt-5.6-sol']
    const selectedLegacy = 'gpt-6-sol'

    // 1. Direct modelPickerSections (launch settings, mobile bot page, single-agent setup)
    const direct = modelPickerSections({
      agent: 'codex',
      models: interleaved,
      current: selectedLegacy,
      query: 'gpt'
    })
    expect(direct.rows.map((row) => row.id)).toEqual(expectedOrder)
    expect(direct.rows.filter((row) => row.legacy).map((row) => row.id)).toEqual([
      'gpt-6-sol',
      'gpt-5.6-sol'
    ])

    // 2. Native chat session option snapshot -> modelPickerSections (Chat composer pill & Mobile chat search)
    // The codex legacy folding is a shipped classifier even though no host ships codex now; the
    // catalog only carries the apply plumbing, so a retained agent's live catalog stands in for it.
    const catalog = getAgentSessionOptionLaunchCatalog('opencode')
    if (!catalog) {
      throw new Error('Expected a launch catalog')
    }
    const snapshot = nativeChatSessionOptionDescriptors({
      agent: 'codex',
      catalog,
      models: interleaved.map((m) => ({
        id: m.id,
        label: m.label,
        isDefault: m.isDefault,
        options: []
      })),
      mode: 'live',
      modelLabel: 'Model',
      liveTransport: 'agent-session',
      model: { currentId: selectedLegacy, valueSource: 'default', tracked: undefined },
      controls: [],
      values: {},
      modelIsCliDefault: false
    })
    const modelDescriptor = snapshot[0]
    expect(modelDescriptor.kind.type).toBe('select')
    const chatChoices = modelDescriptor.kind.type === 'select' ? modelDescriptor.kind.choices : []
    const chatSections = modelPickerSections({
      models: chatChoices,
      current: selectedLegacy,
      query: 'gpt'
    })
    expect(chatSections.rows.map((row) => row.value)).toEqual(expectedOrder)
    expect(chatSections.rows.filter((row) => row.legacy).map((row) => row.value)).toEqual([
      'gpt-6-sol',
      'gpt-5.6-sol'
    ])
    // Browsing with a selected legacy model keeps it in legacy (never hidden, never promoted above current).
    const chatBrowsing = modelPickerSections({
      models: chatChoices,
      current: selectedLegacy,
      expanded: true
    })
    expect(chatBrowsing.rows.map((row) => row.value)).toEqual(['gpt-6.2-sol', 'gpt-6-luna'])
    expect(chatBrowsing.legacy?.rows.map((row) => ({ id: row.value, legacy: row.legacy }))).toEqual(
      [
        { id: 'gpt-6-sol', legacy: true },
        { id: 'gpt-5.6-sol', legacy: true }
      ]
    )

    // The launch picker / switcher / omnibox legs of this contract ran the same models through
    // AgentPickerEntry, whose agent is a retained TuiAgent; the codex legacy folding classifies
    // codex and claude catalogs only, so those surfaces have no carrier for it and are gone with
    // the agents.
  })

  it('lists a named agent catalog ahead of another agent model match', () => {
    const opencode: AgentPickerEntry = {
      agent: 'opencode',
      label: 'OpenCode',
      // Searching the retired predecessor's name still opens this agent's own list.
      aliases: ['codex'],
      rows: [],
      surfaces: ['chat'],
      defaultSurface: 'chat',
      terminal: {},
      structured: {},
      catalog: {
        origin: 'probe',
        fetchedAt: 1,
        models: [
          { id: 'gpt-6.2-sol', label: 'GPT-6.2-Sol', isDefault: true, efforts: [] },
          { id: 'gpt-6-sol', label: 'GPT-6-Sol', isDefault: false, efforts: [] },
          { id: 'gpt-6-luna', label: 'GPT-6-Luna', isDefault: false, efforts: [] }
        ]
      },
      catalogRead: 'settled'
    }
    const dsh: AgentPickerEntry = {
      ...opencode,
      agent: 'dsh',
      label: 'Dsh',
      // Not a Codex successor: the spread must not inherit the alias.
      aliases: [],
      catalog: {
        origin: 'probe',
        fetchedAt: 1,
        models: [{ id: 'gpt-5.3-codex', label: 'GPT-5.3 Codex', isDefault: false, efforts: [] }]
      }
    }
    const results = searchAgentPickerModels([opencode, dsh], 'codex')
    // The named agent's own list keeps catalog order here: the legacy reorder behind the old
    // expectations classified codex catalogs only, and AgentPickerEntry carries retained agents.
    expect(results.map((setup) => `${setup.entry.agent}:${setup.model.id}`)).toEqual([
      'opencode:gpt-6.2-sol',
      'opencode:gpt-6-sol',
      'opencode:gpt-6-luna',
      'dsh:gpt-5.3-codex'
    ])
  })
})
