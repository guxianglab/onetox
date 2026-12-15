// `orca bot connectors [--offer <source>]`: what a bot can use where, or a Connect card for its
// owner. The cloud connectors are retired in this build, so the command refuses up front instead of
// calling a handler the host no longer has.
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'

export const BOT_CONNECTORS_HANDLERS: Record<string, CommandHandler> = {
  'bot connectors': async ({ flags }) => {
    const offering = getOptionalStringFlag(flags, 'offer') !== undefined
    throw new RuntimeClientError(
      'connectors_disabled',
      "Connector connections aren't available in this build: the Slack, GitHub, Linear and Discord "
        + `connectors are retired, so there is nothing to ${offering ? 'offer' : 'list'}.`
    )
  }
}
