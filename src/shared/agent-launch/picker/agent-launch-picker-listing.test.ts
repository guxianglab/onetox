import { expect, it } from 'vitest'
import type { TuiAgent } from '../catalog/tui-agent'
import {
  agentInstallOfferCandidates,
  isAgentMenuZeroReady,
  listAgentMenuRows,
  listAgentPickerEntries,
  listedAgentIds
} from './agent-launch-picker-listing'
import { agentPickerEntriesFromRows, type AgentPickerEntry } from './agent-launch-picker'
import { buildNewTabAgentMenuRows, type NewTabAgentMenuRow } from './agent-launch-picker-rows'

it('lists only agents the host can launch until a search names another', () => {
  const entry = (label: string, row: AgentPickerEntry['rows'][number]): AgentPickerEntry => ({
    agent: row.agent,
    label,
    rows: [row],
    surfaces: row.kind === 'chat-unavailable' ? [] : ['chat'],
    defaultSurface: 'chat',
    terminal: {},
    structured: {},
    catalog: { origin: 'unknown' }
  })
  const notInstalled = [
    entry('Harness', { kind: 'chat', agent: 'dsh', setup: true }),
    entry('Beta', { kind: 'chat-unavailable', agent: 'opencode2', reason: 'not-installed' })
  ]
  const entries = [
    entry('OpenCode', { kind: 'chat', agent: 'opencode' }),
    entry('DeepSeek', { kind: 'cli', agent: 'dsh' }),
    ...notInstalled
  ]
  const listed = (...args: Parameters<typeof listAgentPickerEntries>) =>
    listAgentPickerEntries(...args).map((row) => row.label)
  expect(listed(entries, '')).toEqual(['OpenCode', 'DeepSeek'])
  expect(listed(entries, 'har')).toEqual(['Harness'])
  expect(listed(entries, ' ', 'dsh')).toEqual(['OpenCode', 'DeepSeek', 'Harness'])
  expect(listed(entries, ' ', 'opencode2')).toEqual(['OpenCode', 'DeepSeek'])
  expect(listed(notInstalled, '')).toEqual(['Harness', 'Beta'])
})

it('detects 0-ready settled menus and filters disabled install offer candidates', () => {
  expect(isAgentMenuZeroReady(undefined)).toBe(false)
  expect(isAgentMenuZeroReady({ state: 'loading' })).toBe(false)
  expect(isAgentMenuZeroReady({ state: 'settled', rows: [] })).toBe(true)
  expect(
    isAgentMenuZeroReady({
      state: 'settled',
      rows: [
        { kind: 'chat', agent: 'opencode', setup: true },
        { kind: 'chat-unavailable', agent: 'opencode2', reason: 'not-installed' }
      ]
    })
  ).toBe(true)
  expect(
    isAgentMenuZeroReady({
      state: 'settled',
      rows: [],
      detection: { detectedIds: null, detectionFailed: true, needsServerUpdate: false }
    })
  ).toBe(false)
  expect(
    isAgentMenuZeroReady({
      state: 'settled',
      rows: [],
      detection: { detectedIds: [], detectionFailed: false, needsServerUpdate: true }
    })
  ).toBe(false)
  expect(
    isAgentMenuZeroReady({
      state: 'settled',
      rows: [{ kind: 'cli', agent: 'opencode' }]
    })
  ).toBe(false)
  // `dsh` is not host-installable in this build, so the install offers are opencode2/opencode only.
  expect(agentInstallOfferCandidates(undefined)).toEqual(['opencode2', 'opencode'])
  expect(agentInstallOfferCandidates(['opencode2'])).toEqual(['opencode'])
  expect(agentInstallOfferCandidates(['opencode2', 'opencode'])).toEqual([])
})

it('omits setup-only chats unsearched and agrees agent-for-agent with listAgentPickerEntries', () => {
  const installed: TuiAgent[] = ['opencode', 'opencode2']
  const roster: TuiAgent[] = ['opencode', 'opencode2', 'dsh']
  const rows = buildNewTabAgentMenuRows({
    settings: { agentDefaultSurface: 'chat', disabledTuiAgents: [] },
    detectedOnHost: installed,
    chatAgents: roster,
    chatProgram: (agent) => (installed.includes(agent) ? 'available' : 'installable'),
    hostChatAnswer: () => 'yes',
    offerAgentSetup: true,
    hostPlatform: 'linux'
  })
  const entries = agentPickerEntriesFromRows(
    rows,
    installed,
    () => ({ terminal: {}, structured: {} }),
    (agent) => agent,
    undefined
  )

  const listedRows = listAgentMenuRows(rows)
  const listedEntries = listAgentPickerEntries(entries, '')

  expect(listedRows.some((row) => row.kind === 'chat' && row.setup)).toBe(false)
  expect([...new Set(listedRows.map((row) => row.agent))]).toEqual(['opencode2', 'opencode'])
  expect([...new Set(listedRows.map((row) => row.agent))]).toEqual(
    listedEntries.map((entry) => entry.agent)
  )

  // A typed query keeps setup rows; a host with nothing ready keeps all rows.
  expect(
    listAgentMenuRows(rows, 'dsh').some(
      (row) => row.agent === 'dsh' && row.kind === 'chat' && row.setup
    )
  ).toBe(true)
  const setupOnly: NewTabAgentMenuRow[] = [
    { kind: 'chat', agent: 'dsh', setup: true },
    { kind: 'chat-unavailable', agent: 'opencode', reason: 'not-installed' }
  ]
  expect(listAgentMenuRows(setupOnly)).toEqual(setupOnly)

  const mixed: NewTabAgentMenuRow[] = [
    { kind: 'chat', agent: 'opencode' },
    { kind: 'chat', agent: 'dsh', setup: true },
    { kind: 'chat-unavailable', agent: 'opencode2', reason: 'not-installed' }
  ]
  expect(listAgentMenuRows(mixed, '', 'dsh').map((row) => row.agent)).toEqual(['opencode', 'dsh'])
  expect(listAgentMenuRows(mixed, '', 'opencode2').map((row) => row.agent)).toEqual(['opencode'])
})

it('listedAgentIds returns enabled detected agents, is null-safe, keeps kept, and agrees with menu/picker listing', () => {
  const detected = ['opencode', 'opencode2', 'dsh', 'unknown-agent']
  const disabled: TuiAgent[] = ['dsh']

  expect(listedAgentIds({ detected, disabled })).toEqual(['opencode2', 'opencode'])
  expect(listedAgentIds({ detected: null, disabled })).toEqual([])
  expect(listedAgentIds({ detected: undefined, disabled })).toEqual([])
  expect(
    listedAgentIds({ detected: ['opencode'], disabled: ['opencode'], kept: 'opencode' })
  ).toEqual(['opencode'])
  expect(listedAgentIds({ detected: null, disabled, kept: 'dsh' })).toEqual(['dsh'])
  expect(listedAgentIds({ detected: ['opencode'], disabled, kept: ['opencode', 'dsh'] })).toEqual([
    'opencode',
    'dsh'
  ])

  // Agrees with listAgentMenuRows and listAgentPickerEntries when CLI-installed agents are listed.
  const rows = buildNewTabAgentMenuRows({
    settings: { agentDefaultSurface: 'terminal', disabledTuiAgents: disabled },
    detectedOnHost: ['opencode', 'opencode2', 'dsh'],
    chatAgents: ['opencode', 'opencode2', 'dsh'],
    chatProgram: (agent) =>
      agent === 'opencode' || agent === 'opencode2' ? 'available' : 'installable',
    hostChatAnswer: () => 'yes',
    offerAgentSetup: true,
    hostPlatform: 'linux'
  })
  const entries = agentPickerEntriesFromRows(
    rows,
    ['opencode', 'opencode2', 'dsh'],
    () => ({ terminal: {}, structured: {} }),
    (agent) => agent,
    undefined
  )
  const listed = listedAgentIds({ detected, disabled })
  expect(listed).toEqual([...new Set(listAgentMenuRows(rows).map((row) => row.agent))])
  expect(listed).toEqual(listAgentPickerEntries(entries, '').map((entry) => entry.agent))
})
