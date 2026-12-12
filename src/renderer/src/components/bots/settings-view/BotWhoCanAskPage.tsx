// Who can ask the bot: no connector links people any more, so the page only explains that.
import type { Bot } from '../../../../../shared/bot-types'
import { BotNoConnectors } from '../../settings/bots/BotConnectorsSection'

export function BotWhoCanAskPage({ bot }: { bot: Bot }): React.JSX.Element {
  return <BotNoConnectors bot={bot} />
}
