import { useCardBot } from '@/lib/bot-catalog'
import type {
  NativeChatBlockBotCardKind,
  NativeChatBotCardValues,
  NativeChatMessageBotCard
} from '../../../../shared/native-chat/bot-cards/native-chat-bot-card-kind'
import type { ConnectorOffer } from '../../../../shared/bots/bot-connector-offer'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { NativeChatBotCreateOfferCard } from './NativeChatBotCreateOfferCard'
import { NativeChatBotRequestCard } from './NativeChatBotRequestCard'
import { NativeChatImportDoneCard } from './NativeChatImportDoneCard'
import { NativeChatImportPlanCard } from './NativeChatImportPlanCard'
import { NativeChatMemoryUpdatedRow } from './NativeChatMemoryUpdatedRow'
import { NativeChatToolAddedCard } from './NativeChatToolAddedCard'
import { SignInOffer } from './NativeChatSignInOffer'
import { NativeChatSentSessionRequest } from './messages/events/NativeChatSentSessionRequest'

export type NativeChatBotCardContext = {
  messageId: string
  timestamp: number | null
  /** The host's line, for a bot this window doesn't list. */
  fallback: string
}

export type NativeChatBlockBotCard = {
  [K in NativeChatBlockBotCardKind]: { kind: K; value: NativeChatBotCardValues[K] }
}[NativeChatBlockBotCardKind]

/** The one connector surface left is this computer's sign-in offer; a bot the window doesn't
 *  list, or one on another host, keeps the status line's own words. */
function ConnectorOfferCard({
  offer,
  messageId,
  fallback
}: {
  offer: ConnectorOffer
  messageId: string
  fallback: string
}): React.JSX.Element {
  const { bot } = useCardBot(offer.botId)
  if (!bot || bot.hostId !== LOCAL_EXECUTION_HOST_ID) {
    return <p className="text-sm text-chat-foreground-faint">{fallback}</p>
  }
  return <SignInOffer bot={bot} offer={offer} messageId={messageId} />
}

const DESKTOP_BOT_CARDS: {
  [K in NativeChatBlockBotCardKind]: (
    card: NativeChatBotCardValues[K],
    context: NativeChatBotCardContext
  ) => React.JSX.Element
} = {
  memoryUpdated: (note) => <NativeChatMemoryUpdatedRow note={note} />,
  connectorOffer: (offer, { messageId, fallback }) => (
    <ConnectorOfferCard offer={offer} messageId={messageId} fallback={fallback} />
  ),
  importPlan: (plan, { messageId }) => (
    <NativeChatImportPlanCard plan={plan} messageId={messageId} />
  ),
  importDone: (done) => <NativeChatImportDoneCard done={done} />,
  botRequest: (card, { messageId, timestamp, fallback }) => (
    <NativeChatBotRequestCard
      card={card}
      cardId={messageId}
      timestamp={timestamp}
      fallback={fallback}
    />
  ),
  sentSessionRequest: (card, { timestamp }) => (
    <NativeChatSentSessionRequest card={card} timestamp={timestamp} />
  ),
  googleSetup: (_card, { fallback }) => (
    <p className="text-sm text-chat-foreground-faint">{fallback}</p>
  ),
  createOffer: (offer, { messageId, fallback }) => (
    <NativeChatBotCreateOfferCard offer={offer} messageId={messageId} fallback={fallback} />
  )
}

function drawCard<K extends NativeChatBlockBotCardKind>(
  card: { kind: K; value: NativeChatBotCardValues[K] },
  context: NativeChatBotCardContext
): React.JSX.Element {
  const draw: (
    value: NativeChatBotCardValues[K],
    context: NativeChatBotCardContext
  ) => React.JSX.Element = DESKTOP_BOT_CARDS[card.kind]
  return draw(card.value, context)
}

export function NativeChatBotBlockCardSurface({
  card,
  context
}: {
  card: NativeChatBlockBotCard
  context: NativeChatBotCardContext
}): React.JSX.Element {
  return drawCard(card, context)
}

export function NativeChatMessageBotCardSurface({
  card,
  timestamp
}: {
  card: NativeChatMessageBotCard
  timestamp: number | null
}): React.JSX.Element {
  switch (card.kind) {
    case 'toolAdded':
      return <NativeChatToolAddedCard added={card.value} timestamp={timestamp} />
  }
}
