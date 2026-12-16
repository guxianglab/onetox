// The Connect card a bot asks OneTox to put in its chat (`orca bot connectors --offer`). Older clients and
// the phone paint its `text` as a plain line.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type {
  AgentJournalItemBody,
  AgentJournalPlainStatusItem
} from '../agent-session/journal/agent-session-journal-types'
import { CONNECTOR_SOURCE_NAMES } from '../connectors/external-conversation-link'
import { botLinearWorkspaces, botSlackApps, type Bot } from '../bot-types'
import { CONNECTOR_OFFER_NO_DIRECTIONS } from './connector-offer-directions'
import { orcaCloudNeedsSignIn, serverSignInSteps, type OrcaSignInServer } from './host-orca-sign-in'

export const CONNECTOR_OFFER_SOURCES = ['slack', 'linear'] as const
export type ConnectorOfferSource = (typeof CONNECTOR_OFFER_SOURCES)[number]
export type LinkedOfferSource = ConnectorOfferSource

export const CONNECTOR_OFFER_NAMES: Record<ConnectorOfferSource, string> = {
  ...CONNECTOR_SOURCE_NAMES
}

/** What `--offer` takes: the connectors. */
export const OFFER_SOURCES = [...CONNECTOR_OFFER_SOURCES] as const
export type OfferSource = (typeof OFFER_SOURCES)[number]

export const CONNECTOR_OFFER_PRESENTATION = 'connector-offer'

export const ConnectorOfferSchema = lazyZodSchema(() =>
  z.object({
    botId: z.string().min(1),
    source: z.enum(OFFER_SOURCES),
    /** A workspace the owner named that the bot isn't in yet: the card adds it. */
    workspace: z.string().trim().min(1).max(200).optional(),
    /** Already connected: the card adds access (another Slack or Linear workspace). */
    addAccess: z.literal(true).optional(),
    /** The host is signed out of OneTox: the card is a Sign in line for the source's events. */
    signIn: z.literal(true).optional()
  })
)

export type ConnectorOffer = z.infer<typeof ConnectorOfferSchema>

/** What a connected source's add-access card adds: another workspace of that connector. */
export function addAccessWhat(source: LinkedOfferSource): string {
  return `another ${CONNECTOR_OFFER_NAMES[source]} workspace`
}

// "Slack events": what a sign-in card is for.
function signInWhat(source: OfferSource): string {
  return `${CONNECTOR_OFFER_NAMES[source]} events`
}

/** The line a client that can't draw the card shows instead; `server` names a headless host. */
export function connectorOfferText(
  offer: ConnectorOffer,
  botName: string,
  server?: OrcaSignInServer
): string {
  if (offer.signIn) {
    const steps = serverSignInSteps(server, botName, 'owner')
    return steps
      ? `${signInWhat(offer.source)} need OneTox Cloud sign-in on ${server}. ${steps} Then tell ${botName}.`
      : `${signInWhat(offer.source)} need OneTox Cloud sign-in. Sign in to OneTox Cloud on your computer, then tell ${botName}.`
  }
  const name = CONNECTOR_OFFER_NAMES[offer.source]
  if (offer.addAccess) {
    return `${botName} asks to add ${addAccessWhat(offer.source)}. Add them from ${name} on ${botName}'s page in OneTox on your computer.`
  }
  const what = offer.workspace ? `${name} (${offer.workspace})` : name
  return `${botName} asks to connect ${what}. Connect it from Add connector on ${botName}'s page in OneTox on your computer.`
}

export function connectorOfferBody(
  offer: ConnectorOffer,
  botName: string,
  server?: OrcaSignInServer
): AgentJournalPlainStatusItem & { connectorOffer: ConnectorOffer } {
  return {
    kind: 'status',
    text: connectorOfferText(offer, botName, server),
    presentation: CONNECTOR_OFFER_PRESENTATION,
    connectorOffer: offer
  }
}

/** The offer on a journal item, or null when it carries none or one this build can't read. */
export function connectorOfferOf(body: AgentJournalItemBody): ConnectorOffer | null {
  if (!('connectorOffer' in body)) {
    return null
  }
  const parsed = ConnectorOfferSchema.safeParse(body.connectorOffer)
  return parsed.success ? parsed.data : null
}

type OfferingBot = Pick<Bot, 'slackApps' | 'linearWorkspaces'>

function connected(bot: OfferingBot, source: LinkedOfferSource): boolean {
  return source === 'slack' ? botSlackApps(bot).length > 0 : botLinearWorkspaces(bot).length > 0
}

/** Whether a Linear workspace the owner named is one the bot is in; the others' names live in the cloud. */
function inNamedLinearWorkspace(bot: OfferingBot, workspace: string): boolean {
  const wanted = workspace.toLowerCase()
  return botLinearWorkspaces(bot).some(
    (entry) =>
      entry.workspaceName.toLowerCase() === wanted || entry.urlKey?.toLowerCase() === wanted
  )
}

/**
 * A host signed out of OneTox offers Sign in for a connector it already has (one it lacks gets the
 * Connect card, whose setup asks for sign-in first). Null when the offer isn't a sign-in one.
 */
export function signInOfferReply(
  bot: OfferingBot,
  source: LinkedOfferSource,
  status: string | undefined,
  _server?: OrcaSignInServer
): { offered: boolean; message: string } | null {
  const signedOut = orcaCloudNeedsSignIn(status)
  if (!(signedOut && connected(bot, source))) {
    return null
  }
  return {
    offered: true,
    message: `Your owner now sees a Sign in line for ${signInWhat(source).toLowerCase()} in this chat. Once they sign in, they'll tell you; then save it again.${CONNECTOR_OFFER_NO_DIRECTIONS}`
  }
}

/** What `bot connectors --offer` answers. A source the bot has gets the card that adds access (another
 *  workspace), except a Linear workspace it is already in. The bot eval's stand-in answers with it too. */
export function connectorOfferReply(
  bot: OfferingBot,
  source: LinkedOfferSource,
  workspace: string | undefined
): { offered: boolean; message: string; addAccess?: true } {
  const name = CONNECTOR_OFFER_NAMES[source]
  if (source === 'linear' && workspace && inNamedLinearWorkspace(bot, workspace)) {
    return {
      offered: false,
      message: `${name} is already connected in ${workspace}; no card was shown.`
    }
  }
  // A workspace named for Slack or Linear gets its own Add workspace card.
  if (connected(bot, source) && !workspace) {
    return {
      offered: true,
      addAccess: true,
      message: `${name} is already connected. Your owner now sees a card in this chat to add ${addAccessWhat(source)}${workspace ? ` (${workspace})` : ''}; don't ask which. Before using a new one, check with \`orca bot connectors\`.`
    }
  }
  return {
    offered: true,
    message: `Your owner now sees a Connect card for ${name}${workspace ? ` (${workspace})` : ''} in this chat; it turns to Connected once they connect it.${CONNECTOR_OFFER_NO_DIRECTIONS} Before using it, check with \`orca bot connectors\`.`
  }
}
