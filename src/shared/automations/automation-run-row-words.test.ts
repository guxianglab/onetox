import { describe, expect, it } from 'vitest'
import { EVENT_ONLY_SCHEDULE } from '../automation-event-triggers'
import type { AutomationRunMessage, AutomationRunMessageEvent } from './automation-run-message'
import {
  automationRunFacts,
  automationRunReason,
  sayAutomationRunEnglish,
  type AutomationRunWording,
  type SayAutomationRun
} from './automation-run-row-words'

function reused(
  event: Omit<AutomationRunMessageEvent, 'occurredAt' | 'replayed'>
): AutomationRunMessage {
  return {
    runId: 'r1',
    automation: {
      id: 'a1',
      name: 'Triage',
      enabled: true,
      nextRunAt: 0,
      updatedAt: 0,
      ...EVENT_ONLY_SCHEDULE,
      workspaceId: null
    },
    trigger: 'manual',
    event: { ...event, occurredAt: 0, replayed: true },
    instructionsLength: 0
  }
}

function wording(say: SayAutomationRun): AutomationRunWording {
  return { say, formatTime: () => '10:30', schedule: '' }
}

describe('a reused event', () => {
  // The connector relays the event words came from are retired, so a saved run's event reads as the
  // generic "Event"; these tests pin the generic machinery through a wording that supplies words.
  it('lowercases only the event word, keeping acronyms', () => {
    const acronym: SayAutomationRun = (key, params) =>
      key === 'what.other' ? 'CI failed' : sayAutomationRunEnglish(key, params)
    const run = reused({ source: 'github', event: 'ci_failed', place: 'Stablyai/OneTox#41979' })
    expect(automationRunReason(run, 'ran', 0, wording(acronym))).toBe('Reused CI failed · #41979')
  })

  it('keeps the capitals of a leading place and of a word next to a caseless script', () => {
    const placeFirst: SayAutomationRun = (key, params) =>
      key === 'whatOn'
        ? `${params?.where} の ${params?.what}`
        : key === 'what.other'
          ? 'Issue 作成'
          : sayAutomationRunEnglish(key, params)
    const mention = reused({ source: 'linear', event: 'mentioned', place: 'ENG-123' })
    const issue = reused({ source: 'github', event: 'issue_opened', place: 'Stablyai/OneTox#1' })
    expect(automationRunFacts(mention, 0, wording(placeFirst))).toBe(
      'Reused event: ENG-123 の Issue 作成 · from 10:30'
    )
    expect(automationRunReason(issue, 'ran', 0, wording(placeFirst))).toBe('Reused Issue 作成 · #1')
  })
})
