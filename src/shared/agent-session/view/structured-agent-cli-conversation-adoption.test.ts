import { describe, expect, it } from 'vitest'
import { STRUCTURED_AGENT_SESSION_RESUME_HISTORY_RUNTIME_CAPABILITY } from '../capabilities/structured-agent-session-surface-capabilities'
import { hostSupportsCliConversationResume } from './structured-agent-cli-conversation-adoption'

const V1_4_287_CAPABILITIES = [STRUCTURED_AGENT_SESSION_RESUME_HISTORY_RUNTIME_CAPABILITY]

describe('hostSupportsCliConversationResume', () => {
  it('admits retained agents on a v1.4.287 capability set and refuses unknown row agents', () => {
    expect(hostSupportsCliConversationResume('dsh', V1_4_287_CAPABILITIES)).toBe(true)
    expect(hostSupportsCliConversationResume('opencode', V1_4_287_CAPABILITIES)).toBe(true)
    expect(hostSupportsCliConversationResume('opencode2', V1_4_287_CAPABILITIES)).toBe(true)
    expect(hostSupportsCliConversationResume('claude', V1_4_287_CAPABILITIES)).toBe(false)
    expect(hostSupportsCliConversationResume('claude', undefined)).toBe(false)
  })
})
