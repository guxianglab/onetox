// A Connect card shows only in the bot's OneTox chat. When that chat answers a Slack, Linear or GitHub
// thread, the offer's answer tells the bot so, and how its owner gets from the thread to the card.
import {
  conversationPlaceText,
  type ExternalConversationLink
} from '../connectors/external-conversation-link'
import { CONNECTOR_OFFER_NAMES, addAccessWhat, type ConnectorOffer } from './bot-connector-offer'

type ThreadLink = Pick<ExternalConversationLink, 'source' | 'bot' | 'place'>

/**
 * The line the bot ends a Slack answer with. OneTox Cloud puts its "Open this thread in OneTox" link under
 * a Slack answer that asks, in English and on one line, to open, answer or check something in OneTox,
 * so this line always starts "Open OneTox to" (pinned against the cloud's pattern in the tests).
 */
export function connectorOfferOpenLine(offer: ConnectorOffer): string {
  if (offer.signIn) {
    return 'Open OneTox to sign in to OneTox Cloud.'
  }
  if (offer.addAccess) {
    return `Open OneTox to add ${addAccessWhat(offer.source)}.`
  }
  return `Open OneTox to connect ${CONNECTOR_OFFER_NAMES[offer.source]}.`
}

/**
 * What the offer's answer adds when the turn answers a conversation outside OneTox (`link`, given only
 * then): that the card isn't there, and how the owner reaches it. Slack's link comes from the line
 * (as plain text: the cloud adds it to no table), Linear's from its agent session; GitHub has none.
 * Null for another bot's link.
 */
export function connectorOfferThreadNote(
  botId: string,
  link: ThreadLink | null | undefined,
  offer: ConnectorOffer
): string | null {
  if (!link || link.bot?.botId !== botId) {
    return null
  }
  const shown = `The card shows only in OneTox, not in ${conversationPlaceText(link)}, so don't say it is there. Your final message goes there.`
  if (link.source === 'slack') {
    return `${shown} End it with this line, word for word and in English even if the rest is in another language, and put no table in that message: "${connectorOfferOpenLine(offer)}" OneTox then adds a link to this chat under it, so don't write one yourself.`
  }
  const linear =
    link.source === 'linear'
      ? " Linear's agent session on the issue shows Open in OneTox, which opens this chat."
      : ''
  return `${shown} Say in it that the card is waiting in OneTox.${linear}`
}
