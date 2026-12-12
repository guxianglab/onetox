import { describe, expect, it } from 'vitest'
import type { AgentCatalogEntry } from '@/lib/agent-catalog/agent-catalog'
import {
  DEFAULT_AGENT_AUTO_VALUE,
  DEFAULT_AGENT_BLANK_VALUE,
  defaultTuiAgentToSelectValue,
  resolveDefaultAgentSelectOptions,
  selectValueToDefaultTuiAgent
} from './default-agent-select-value'

const CATALOG: AgentCatalogEntry[] = [
  {
    id: 'opencode',
    label: 'OpenCode',
    cmd: 'opencode',
    homepageUrl: 'https://example.com/opencode'
  },
  { id: 'dsh', label: 'DeepSeek', cmd: 'dsh', homepageUrl: 'https://example.com/dsh' }
]

describe('default-agent-select-value', () => {
  it('maps persisted defaultTuiAgent values to select values', () => {
    expect(defaultTuiAgentToSelectValue(null)).toBe(DEFAULT_AGENT_AUTO_VALUE)
    expect(defaultTuiAgentToSelectValue(undefined)).toBe(DEFAULT_AGENT_AUTO_VALUE)
    expect(defaultTuiAgentToSelectValue('blank')).toBe(DEFAULT_AGENT_BLANK_VALUE)
    expect(defaultTuiAgentToSelectValue('opencode')).toBe('opencode')
    expect(defaultTuiAgentToSelectValue('dsh')).toBe('dsh')
    expect(defaultTuiAgentToSelectValue('removed-agent')).toBe(DEFAULT_AGENT_AUTO_VALUE)
  })

  it('maps select values back to persisted defaultTuiAgent values', () => {
    expect(selectValueToDefaultTuiAgent(DEFAULT_AGENT_AUTO_VALUE)).toBeNull()
    expect(selectValueToDefaultTuiAgent(DEFAULT_AGENT_BLANK_VALUE)).toBe('blank')
    expect(selectValueToDefaultTuiAgent('opencode')).toBe('opencode')
    expect(selectValueToDefaultTuiAgent('dsh')).toBe('dsh')
    expect(selectValueToDefaultTuiAgent('not-an-agent')).toBeNull()
  })

  it('round-trips Auto, Blank Terminal, and agent IDs', () => {
    const values = [null, 'blank', 'opencode', 'dsh'] as const
    for (const value of values) {
      expect(selectValueToDefaultTuiAgent(defaultTuiAgentToSelectValue(value))).toBe(value)
    }
  })

  it('filters disabled agents and retains an uninstalled saved default', () => {
    const installed = [CATALOG[0]]

    expect(
      resolveDefaultAgentSelectOptions({
        installedAgents: installed,
        disabledTuiAgents: ['dsh'],
        savedDefault: null,
        catalog: CATALOG
      }).map((entry) => entry.id)
    ).toEqual(['opencode'])

    expect(
      resolveDefaultAgentSelectOptions({
        installedAgents: installed,
        disabledTuiAgents: [],
        savedDefault: 'dsh',
        catalog: CATALOG
      }).map((entry) => entry.id)
    ).toEqual(['opencode', 'dsh'])

    expect(
      resolveDefaultAgentSelectOptions({
        installedAgents: installed,
        disabledTuiAgents: [],
        savedDefault: 'blank',
        catalog: CATALOG
      }).map((entry) => entry.id)
    ).toEqual(['opencode'])
  })
})
