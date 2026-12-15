import { describe, expect, it } from 'vitest'
import type { NativeChatBlock } from '../../native-chat-types'
import { nativeChatAskRunBlocks } from './native-chat-ask-row'

const ask = (callId: string, input: unknown): NativeChatBlock => ({
  type: 'tool-call',
  name: 'ask',
  input,
  callId
})

describe('ask rows', () => {
  it('keeps an `ask` call without questions as an ordinary tool row', () => {
    const call = ask('call-2', { prompt: 'Summarize the diff' })
    expect(nativeChatAskRunBlocks([call])).toEqual({ asks: [], unansweredAsks: [], work: [call] })
  })
})
