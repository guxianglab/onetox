import { subscribeOpenCodeNativeChatTranscript } from './transcript-history/opencode/transcript-opencode-subscribe'
import { resolveNativeChatTranscriptAgent } from '../../shared/native-chat/native-chat-agent-support'
import type {
  NativeChatTranscriptSubscription,
  SubscribeNativeChatTranscriptArgs
} from './transcript-watching/transcript-watch-contract'

/** opencode reads through its own store path; the per-agent JSONL decoders went with their agents. */
export async function subscribeNativeChatTranscript(
  args: SubscribeNativeChatTranscriptArgs,
  setupSignal?: AbortSignal
): Promise<NativeChatTranscriptSubscription> {
  setupSignal?.throwIfAborted()
  if (resolveNativeChatTranscriptAgent(args.agent) === 'opencode') {
    return subscribeOpenCodeNativeChatTranscript(
      args,
      setupSignal,
      {},
      args.agent === 'zcode' ? 'zcode' : undefined
    )
  }
  return { unsubscribe: () => {}, watching: false }
}
