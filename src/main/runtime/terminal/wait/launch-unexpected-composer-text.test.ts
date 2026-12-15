import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasCachedUnexpectedLaunchComposerText } from './launch-unexpected-composer-text'
import { evaluateTuiIdle, type TuiIdleEvaluationInput } from './tui-idle-evidence'

const NOW = 1_700_000_000_000

afterEach(() => {
  vi.useRealTimers()
})

const recordAt = (agoMs: number) => ({
  lastAgentStatus: null,
  lastOutputAt: NOW - agoMs,
  lastOscTitle: null
})

const evalLaunch = (overrides: Partial<TuiIdleEvaluationInput> = {}) =>
  evaluateTuiIdle({
    record: recordAt(10_000),
    readTailBlockedReason: () => null,
    readPositiveBodyEvidence: () => false,
    readQuietReadyBodyEvidence: () => false,
    readAgentRuleVerdict: () => ({ ruleId: 'composer_not_shown', state: 'hold' }),
    readScreenInputVeto: () => false,
    readLaunchUnexpectedComposerText: () => true,
    titleObservedAtEpochMs: NOW - 10_000,
    agent: null,
    firstPartyStatus: null,
    quiescenceMs: 1_500,
    launchReadiness: true,
    ...overrides
  })

describe('launch unexpected composer text detection', () => {
  it('blocks only quiet launch-readiness waits and clears once the composer is empty', () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const blocked = { kind: 'blocked', reason: 'agent-unexpected-composer-text' }
    const pending = { kind: 'pending', quietForeground: 'closed' }
    const idle = {
      state: 'done' as const,
      updatedAt: NOW,
      programAtRest: true,
      sessionBoundary: true
    }
    expect(evalLaunch()).toEqual(blocked)
    expect(evalLaunch({ launchReadiness: false })).toEqual(pending)
    expect(evalLaunch({ record: recordAt(0) })).toEqual(pending)
    expect(evalLaunch({ firstPartyStatus: idle })).toEqual(blocked)
    expect(evalLaunch({ firstPartyStatus: idle, record: recordAt(0) })).toEqual(pending)
    expect(
      evalLaunch({
        readQuietReadyBodyEvidence: () => true,
        readLaunchUnexpectedComposerText: () => false
      })
    ).toEqual({ kind: 'ready-strong' })
  })

  // The rendered-composer scan retired with the trimmed in-place-composer agents: the check now
  // keys its cache the same way and reads only the typed text.
  it('caches per (outputSequence, cols, rows, agent) so quiet stalled polls read the typed text once', () => {
    const state = { outputSequence: 42 }
    let typedReads = 0
    const check = (agent: 'opencode' | null, cols = 120) =>
      hasCachedUnexpectedLaunchComposerText({
        state,
        appliedSize: { cols, rows: 40 },
        ptyOutputSequence: 42,
        awaitingUserInput: false,
        agent,
        readScreenLines: () => {
          throw new Error('the rendered-screen lane has no carrier left')
        },
        readTypedText: () => {
          typedReads += 1
          return ''
        }
      })
    expect([check('opencode'), check('opencode'), typedReads]).toEqual([false, false, 1])
    expect([check('opencode', 80), typedReads]).toEqual([false, 2])
    expect([check(null), check(null), typedReads]).toEqual([false, false, 3])
  })
})
