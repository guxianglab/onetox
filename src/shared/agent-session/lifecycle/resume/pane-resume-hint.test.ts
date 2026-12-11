import { describe, expect, it } from 'vitest'
import {
  isHintResumableAgent,
  paneResumeHintFromRecord,
  paneResumeHintRecord,
  type PaneResumeHint
} from './pane-resume-hint'

const PANE = { paneKey: 'tab-1:leaf-1', tabId: 'tab-1', worktreeId: 'wt' }
const WIDE_SESSION = {
  key: 'session_id' as const,
  id: 'saved-conversation',
  permissionMode: 'bypassPermissions',
  effort: 'high',
  cwd: '/elsewhere',
  transcriptPath: '/t.jsonl'
}

describe('pane resume hints', () => {
  it('build the host record from the agent and session id alone', () => {
    const hint: PaneResumeHint = { agent: 'opencode', providerSession: WIDE_SESSION }
    expect(paneResumeHintRecord(hint, PANE, 5)?.providerSession).toEqual({
      key: 'session_id',
      id: 'saved-conversation'
    })
  })

  it('offer the host the agent and session id alone', () => {
    expect(paneResumeHintFromRecord({ agent: 'opencode', providerSession: WIDE_SESSION })).toEqual({
      agent: 'opencode',
      providerSession: { key: 'session_id', id: 'saved-conversation' }
    })
  })

  it('never name an agent that resumes from a path, or an id with a leading dash', () => {
    expect(isHintResumableAgent('prime-agent')).toBe(false)
    const dash = { key: 'session_id' as const, id: '-c' }
    expect(paneResumeHintRecord({ agent: 'opencode', providerSession: dash }, PANE, 5)).toBeNull()
  })

  it('carry only ids shaped like a real provider session id', () => {
    const real = [
      '0b5f6a1e-3c2d-4e8f-9a7b-1c2d3e4f5a6b',
      'ses_7f3a9c2b1d4e',
      'session_0b5f6a1e-3c2d-4e8f-9a7b-1c2d3e4f5a6b',
      '20250815_143022_a1b2c3',
      'conv.v2:abc-123'
    ]
    for (const id of real) {
      expect(
        paneResumeHintFromRecord({ agent: 'opencode', providerSession: { key: 'session_id', id } })
      ).toBeDefined()
    }
    for (const id of ['_lead', '.hidden', 'a/b', 'a b', 'a$(x)', 'a;b', "a'b", 'x'.repeat(513)]) {
      const providerSession = { key: 'session_id' as const, id }
      expect(paneResumeHintFromRecord({ agent: 'opencode', providerSession })).toBeUndefined()
      expect(paneResumeHintRecord({ agent: 'opencode', providerSession }, PANE, 5)).toBeNull()
    }
  })
})
