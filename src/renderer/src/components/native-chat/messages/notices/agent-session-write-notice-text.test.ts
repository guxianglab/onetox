import { describe, expect, it } from 'vitest'
import { readAgentSessionRefusalDetails } from '../../../../../../shared/agent-session/failures/agent-session-refusal-details'
import { agentSessionRefusalFailure } from '../../../../../../shared/agent-session/failures/agent-session-write-failure'
import { agentSessionWriteFailureText } from './agent-session-write-notice-text'

describe('agentSessionWriteFailureText pickUnavailable', () => {
  it('interpolates target and current agent display names when refusal details carry them', () => {
    const details = readAgentSessionRefusalDetails('agent_session_operation_invalid', {
      reason: 'pickUnavailable',
      agent: 'opencode',
      targetAgent: 'dsh'
    })
    expect(details).toEqual({
      reason: 'pickUnavailable',
      agent: 'opencode',
      targetAgent: 'dsh'
    })
    const failure = agentSessionRefusalFailure({
      code: 'agent_session_operation_invalid',
      details
    })
    expect(agentSessionWriteFailureText(failure, 'composer-send')).toBe(
      "DeepSeek Harness isn't available on the computer running this chat, so this chat stays on OpenCode. Install DeepSeek Harness there or pick another agent. Your message was not sent."
    )
  })

  it('falls back to generic agent copy when an older host omits agent identities', () => {
    const details = readAgentSessionRefusalDetails('agent_session_operation_invalid', {
      reason: 'pickUnavailable'
    })
    const failure = agentSessionRefusalFailure({
      code: 'agent_session_operation_invalid',
      details
    })
    expect(agentSessionWriteFailureText(failure, 'composer-send')).toBe(
      "That agent isn't available on the computer running this chat, so this chat stays on its agent. Install it there or pick another agent. Your message was not sent."
    )
  })
})
