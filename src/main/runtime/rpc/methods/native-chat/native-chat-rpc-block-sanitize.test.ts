import { describe, expect, it } from 'vitest'
import { sanitizeNativeChatRpcBlock } from './native-chat-rpc-block-sanitize'

describe('sanitizeNativeChatRpcBlock', () => {
  // Retired with the OMP html-form lane: an oversize form no longer converts to questions, so
  // there is no size-budgeted conversion left to pin.

  it('keeps a small OMP form as html', () => {
    const input = { html: '<form><label>Name <input name="n"></label></form>' }
    expect(sanitizeNativeChatRpcBlock({ type: 'tool-call', name: 'ask', input }, 'mobile')).toEqual(
      {
        type: 'tool-call',
        name: 'ask',
        input
      }
    )
  })
})
