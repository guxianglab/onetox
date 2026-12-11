// Where a bot's background work started, for a turn that later starts on its own (that work finished)
// and so posts nothing by itself: the Slack thread or DM whose delivery opened the starting turn, as
// that turn's origin record (#486) also names it. Chats of their own only (a thread's, a DM's, a
// thread's inside a DM), never the bot's Chat, which answers many conversations.
import type { ReplyTarget } from '../external-conversations/external-conversation-types'
import type { BotWakingPlace } from './bot-request-asker'

/** Slack mirror removed; returns null. */
export async function wakeReplyPlace(
  _botId: string,
  _target: ReplyTarget | null,
  _answersConversation: (conversation: ReplyTarget['key']) => Promise<boolean>,
  _readOrigin: () => Promise<BotWakingPlace | null>
): Promise<{ place: string; laterTurn: true } | null> {
  return null
}
