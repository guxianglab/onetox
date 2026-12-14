import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import type { SubscribeNativeChatTranscriptArgs } from '../../../../native-chat/transcript-watching/transcript-watch-contract'
import { MOBILE_BRIDGE_MAX_FRAME_BYTES } from '../../../../../shared/mobile-bridge/mobile-bridge-frame-bytes'
import { OrcaRuntimeService } from '../../../orca-runtime'
import { eraseRpcMethods, type RpcContext } from '../../core'
import { NATIVE_CHAT_METHODS } from './native-chat'

const watched = vi.hoisted((): { args: SubscribeNativeChatTranscriptArgs | null } => ({
  args: null
}))

vi.mock('../../../../native-chat/transcript-watch', () => ({
  subscribeNativeChatTranscript: async (args: SubscribeNativeChatTranscriptArgs) => {
    watched.args = args
    return { watching: true, unsubscribe: () => {} }
  }
}))

const METHODS = eraseRpcMethods(NATIVE_CHAT_METHODS)

afterEach(() => {
  watched.args = null
})

const TEXT_CHARS = 60_000

function mobile(): RpcContext {
  return { runtime: new OrcaRuntimeService(), clientKind: 'mobile', connectionId: 'c1' }
}

type Frame = {
  type: string
  messages?: NativeChatMessage[]
  hasMore?: boolean
  beforeOffset?: number
}

async function subscribe(
  sourceOrder: boolean,
  resumeAfter?: { id: string; transcriptOrder: number; timestamp: number | null }
): Promise<Frame[]> {
  const method = METHODS.find((candidate) => candidate.name === 'nativeChat.subscribe')
  if (!method || !('stream' in method)) {
    throw new Error('nativeChat.subscribe missing')
  }
  const frames: Frame[] = []
  const capabilities = sourceOrder ? { transcriptSourceOrder: 1 } : {}
  const params = { agent: 'claude', sessionId: 's', capabilities, resumeAfter }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler emits transcript frames.
  await method.handler(params, mobile(), (frame) => frames.push(frame as Frame))
  return frames
}

// The size the mobile shell checks: the whole frame inside its bridge event envelope.
function bridgeEventBytes(frame: Frame): number {
  return Buffer.byteLength(
    JSON.stringify({ v: 1, type: 'event', id: 'stream-1', seq: 1, payload: frame })
  )
}

function row(index: number): NativeChatMessage {
  return {
    id: `row-${index}`,
    role: 'assistant',
    blocks: [{ type: 'text', text: 'x'.repeat(TEXT_CHARS) }],
    timestamp: 1_700_000_000_000 + index,
    source: 'transcript',
    transcriptOrder: index * 100_000
  }
}

describe('nativeChat mobile frame bounds', () => {
  it('splits mobile append bursts under the frame budget', async () => {
    const frames = await subscribe(false)
    const rows = Array.from({ length: 12 }, (_, index) => row(index))
    watched.args?.onAppend(rows)

    expect(frames.length).toBeGreaterThan(1)
    for (const frame of frames) {
      expect(bridgeEventBytes(frame)).toBeLessThanOrEqual(MOBILE_BRIDGE_MAX_FRAME_BYTES)
    }
    expect(frames.flatMap((frame) => frame.messages ?? [])).toEqual(rows)
  })

  it('keeps a large reconnect catch-up contiguous with the resume row', async () => {
    const rows = Array.from({ length: 13 }, (_, index) => row(index))
    const frames = await subscribe(true, {
      id: 'row-2',
      transcriptOrder: 200_000,
      timestamp: rows[2].timestamp!
    })
    watched.args?.onInitialSnapshot?.(rows, false, 0)

    expect(frames.length).toBeGreaterThan(1)
    expect(frames[0]).toMatchObject({
      type: 'snapshot',
      resumed: true,
      hasMore: true,
      beforeOffset: 200_000
    })
    expect(frames[0].messages?.[0].id).toBe('row-2')
    expect(frames.slice(1).every((frame) => frame.type === 'appended')).toBe(true)
    for (const frame of frames) {
      expect(bridgeEventBytes(frame)).toBeLessThanOrEqual(MOBILE_BRIDGE_MAX_FRAME_BYTES)
    }
    expect(frames.flatMap((frame) => frame.messages ?? [])).toEqual(rows.slice(2))
  })

  it('delivers a lone row that fits the frame cap instead of a placeholder', async () => {
    // Mobile clips each text block to 64K chars, so a row this large needs many blocks.
    const big = {
      ...row(1),
      blocks: Array.from({ length: 10 }, () => ({
        type: 'text' as const,
        text: 'x'.repeat(62_000)
      }))
    }
    expect(bridgeEventBytes({ type: 'appended', messages: [big] })).toBeGreaterThan(600 * 1024)
    const frames = await subscribe(true)
    watched.args?.onInitialSnapshot?.([row(0), big], true, 0)
    watched.args?.onAppend([big])

    expect(frames.map((frame) => frame.messages?.map((message) => message.id))).toEqual([
      ['row-1'],
      ['row-1']
    ])
    for (const frame of frames) {
      expect(frame.messages).toEqual([big])
      expect(bridgeEventBytes(frame)).toBeLessThanOrEqual(MOBILE_BRIDGE_MAX_FRAME_BYTES)
    }
  })
})
