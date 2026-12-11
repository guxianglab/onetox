import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  evaluateTuiIdle,
  PROGRAM_SIGN_IN_BLOCK_PERSIST_MS,
  type TuiIdleEvaluationInput
} from './tui-idle-evidence'

const FIXED_NOW = 1_700_000_000_000

function baseInput(overrides: Partial<TuiIdleEvaluationInput> = {}): TuiIdleEvaluationInput {
  return {
    record: { lastAgentStatus: null, lastOutputAt: FIXED_NOW, lastOscTitle: null },
    readTailBlockedReason: () => null,
    readPositiveBodyEvidence: () => false,
    readQuietReadyBodyEvidence: () => false,
    readAgentRuleVerdict: () => null,
    readScreenInputVeto: () => null,
    titleObservedAtEpochMs: null,
    agent: 'opencode',
    firstPartyStatus: {
      state: 'blocked',
      updatedAt: FIXED_NOW,
      programSignInRequiredSince: FIXED_NOW - PROGRAM_SIGN_IN_BLOCK_PERSIST_MS - 100
    },
    quiescenceMs: 500,
    ...overrides
  }
}

describe('programSignInRequiredSince scoping', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
  })

  it('fails fast with agent-sign-in-prompt once the sign-in block outlasts the persist window', () => {
    expect(evaluateTuiIdle(baseInput({ agent: 'opencode' }))).toEqual({
      kind: 'blocked',
      reason: 'agent-sign-in-prompt'
    })
    expect(evaluateTuiIdle(baseInput({ agent: 'dsh' }))).toEqual({
      kind: 'blocked',
      reason: 'agent-sign-in-prompt'
    })
  })
})
