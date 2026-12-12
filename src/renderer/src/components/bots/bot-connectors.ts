import { isEnterpriseFeatureEnabled } from '../../../../shared/enterprise'
import type { ComponentType } from 'react'
import { Webhook } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import type { Bot } from '../../../../shared/bot-types'
import { useWebhooksConnector } from './webhooks/use-webhooks-connector'

export type BotConnector = {
  id: 'webhooks'
  label: string
  Icon: ComponentType<{ className?: string }>
  /** False shows the connector as "Coming soon". */
  available: boolean
  /** link: an account the connector list links. chat: set up by asking the bot in its Chat. */
  add: 'link' | 'chat'
}

/** Where people can reach a bot, in the order every connector list shows them. */
export const BOT_CONNECTORS: readonly BotConnector[] = [
  {
    id: 'webhooks',
    get label() {
      return translate('bots.webhooks.name', 'Webhooks')
    },
    Icon: Webhook,
    available: true,
    add: 'chat'
  }
]

/** The connectors that link an account, for lists of linked accounts across bots. */
export const ACCOUNT_CONNECTORS = BOT_CONNECTORS.filter((connector) => connector.add === 'link')

export function isBotConnectorEnabledByEnterprisePolicy(id: BotConnector['id']): boolean {
  return id === 'webhooks' ? isEnterpriseFeatureEnabled('webhooksAndBots') : true
}

/**
 * One bot's connectors: which can be added and which it has. Webhooks count once the bot's host
 * answers with its hooks; until then, or with webhooks off, they're not offered.
 */
export function useBotConnectorState(bot: Bot): {
  /** The registry, less webhooks while they aren't offered. */
  catalog: readonly BotConnector[]
  available: (connector: BotConnector) => boolean
  added: (connector: BotConnector) => boolean
} {
  const webhooks = useWebhooksConnector(bot)
  return {
    catalog: BOT_CONNECTORS.filter((connector) => connector.id !== 'webhooks' || webhooks !== null),
    available: (connector) => connector.id === 'webhooks' && webhooks !== null,
    added: (connector) => connector.id === 'webhooks' && webhooks === 'added'
  }
}
