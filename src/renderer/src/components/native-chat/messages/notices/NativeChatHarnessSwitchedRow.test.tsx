// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { structuredAgentSessionStatusBlock } from '../../../../../../shared/agent-session/view/structured-agent-session-status-block'
import { nativeChatNoticeLook } from '../../../../../../shared/native-chat/transcript/notices/native-chat-notice'
import { AGENT_SESSION_HARNESS_SWITCHED_PRESENTATION } from '../../../../../../shared/agent-session/lifecycle/provider-switch/agent-session-provider-switch'
import { NativeChatNoticeRow } from './NativeChatNoticeRow'

afterEach(() => {
  cleanup()
})

describe('harness-switched inline notice', () => {
  it('projects a persisted harness-switched status item into the inline divider row', () => {
    const block = structuredAgentSessionStatusBlock({
      kind: 'status',
      presentation: AGENT_SESSION_HARNESS_SWITCHED_PRESENTATION,
      text: 'Switched from OpenCode to DeepSeek Harness',
      harnessSwitch: {
        fromAgent: 'opencode',
        toAgent: 'dsh',
        toModel: 'gpt-6.2-sol'
      }
    })

    expect(nativeChatNoticeLook(block)).toEqual({
      kind: 'harness-switched',
      fromAgent: 'opencode',
      toAgent: 'dsh',
      toModel: 'gpt-6.2-sol'
    })

    render(<NativeChatNoticeRow block={block} />)
    const separator = screen.getByRole('separator', {
      name: 'Switched from OpenCode to DeepSeek Harness'
    })
    expect(separator.textContent).toContain('OpenCode')
    expect(separator.textContent).toContain('DeepSeek Harness')
  })

  it('does not misclassify an ordinary status notice as a harness switch', () => {
    const block = structuredAgentSessionStatusBlock({
      kind: 'status',
      text: 'Context compacted',
      presentation: 'compaction'
    })
    expect(nativeChatNoticeLook(block)).toEqual({ kind: 'compaction', failure: null })
  })
})
