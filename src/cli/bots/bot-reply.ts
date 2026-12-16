// `orca bot reply`: posted to the Slack, GitHub, Linear or Discord thread that woke a bot. Those
// connectors are retired in this build, so every form of the command refuses up front instead of
// calling a handler the host no longer has.
import type { CommandHandler } from '../dispatch/dispatch'
import { RuntimeClientError } from '../runtime/connection/types'

export const BOT_REPLY_HANDLERS: Record<string, CommandHandler> = {
  'bot reply': async ({ flags }) => {
    if (flags.has('leave-thread')) {
      throw new RuntimeClientError(
        'connectors_disabled',
        '--leave-thread leaves a connector conversation thread, and connector conversations are not ' +
          'part of this build: the Slack, GitHub, Linear and Discord connectors are retired. There ' +
          'is no thread to leave.'
      )
    }
    throw new RuntimeClientError(
      'connectors_disabled',
      "Connector replies aren't available in this build: the Slack, GitHub, Linear and Discord " +
        'connectors are retired. Nothing was posted or reacted. Put the answer in your final ' +
        "message instead; it goes wherever this chat's results go."
    )
  }
}
