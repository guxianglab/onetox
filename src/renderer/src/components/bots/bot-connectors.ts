import type { ComponentType } from 'react'

export type BotConnector = {
  id: string
  label: string
  Icon: ComponentType<{ className?: string }>
  /** False shows the connector as "Coming soon". */
  available: boolean
  /** link: an account the connector list links. chat: set up by asking the bot in its Chat. */
  add: 'link' | 'chat'
}

/** Where people can reach a bot, in the order every connector list shows them. Local webhooks were
 *  retired (2026-12-14 decision), and no other connector is offered yet. */
export const BOT_CONNECTORS: readonly BotConnector[] = []

/** The connectors that link an account, for lists of linked accounts across bots. */
export const ACCOUNT_CONNECTORS = BOT_CONNECTORS.filter((connector) => connector.add === 'link')
