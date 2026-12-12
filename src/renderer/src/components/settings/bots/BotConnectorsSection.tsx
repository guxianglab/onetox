import React from 'react'
import { Plus } from 'lucide-react'
import { BotToolAppRow } from '@/components/bots/apps/BotToolAppRow'
import {
  type BotConnectorEntry,
  useBotConnectorInventory
} from '@/components/bots/bot-connector-entries'
import { useWebhooksConnector } from '@/components/bots/webhooks/use-webhooks-connector'
import { Button } from '@/components/ui/button'
import { BotWebhooksCard } from '@/components/bots/webhooks/BotWebhooksCard'
import {
  BotConnectorPageShown,
  BotConnectorRowKey,
  botConnectorRowKey,
  openBotConnectorPage,
  useBotConnectorPage
} from '@/components/bots/bot-connector-page'
import { useTranslate } from '@/i18n/use-translate'
import type { Bot } from '../../../../../shared/bot-types'

/** The connectors this list shows: the shared entry type keeps deleted integrations' variants. */
type RetainedConnectorEntry = Extract<BotConnectorEntry, { kind: 'webhooks' | 'app' }>

/** One connector's row in the list, which opens its own page in the list's place. */
function BotConnectorEntryRow({
  bot,
  entry
}: {
  bot: Bot
  entry: RetainedConnectorEntry
}): React.JSX.Element {
  const rowKey = botConnectorRowKey(bot, entry.key)
  return (
    <BotConnectorRowKey.Provider value={rowKey}>
      <BotConnectorEntryCard bot={bot} entry={entry} />
    </BotConnectorRowKey.Provider>
  )
}

function BotConnectorEntryCard({
  bot,
  entry
}: {
  bot: Bot
  entry: RetainedConnectorEntry
}): React.JSX.Element | null {
  const { title } = entry
  switch (entry.kind) {
    case 'webhooks':
      return <BotWebhooksCard bot={bot} title={title} />
    case 'app':
      return <BotToolAppRow bot={bot} entry={entry} title={title} />
  }
}

/** No connectors yet: what they're for. */
export function BotNoConnectors({ bot }: { bot: Bot }): React.JSX.Element {
  return <NoConnectors bot={bot} />
}

function NoConnectors({ bot }: { bot: Bot }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <p className="max-w-64 text-xs leading-5 text-muted-foreground">
        {t(
          'bots.connectors.emptyNote',
          'Connect {{name}} to the world around it: webhook links and the apps it signs in to.',
          { name: bot.name }
        )}
      </p>
    </div>
  )
}

/** A list built like Connectors: its title with Add, then its rows on one rounded card; a row's page
 *  (`page`) takes the list's place, so the title steps aside and the card goes flat. */
export function BotConnectorList({
  title,
  onAdd,
  page = null,
  notices,
  children
}: {
  title: string
  onAdd: (() => void) | null
  page?: string | null
  /** Between the title and the card. */
  notices?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      {page === null ? (
        <>
          {/* pl-3.25: the rows' logos sit 13 px in (the list's 1 px border, p-1 and a row's px-2). */}
          <div className="flex items-center justify-between gap-2 pr-1 pb-1 pl-3.25">
            <h3 className="text-sm font-semibold">{title}</h3>
            {onAdd ? (
              <Button variant="ghost" size="xs" onClick={onAdd}>
                <Plus />
                {t('bots.connectors.add', 'Add')}
              </Button>
            ) : null}
          </div>
          {notices}
        </>
      ) : null}
      {/* The same rows either way, so a page and its dialogs keep their state. */}
      <div
        data-page={page !== null}
        className="rounded-[10px] border border-border bg-card p-1 data-[page=true]:rounded-none data-[page=true]:border-0 data-[page=true]:bg-transparent data-[page=true]:p-0"
      >
        {children}
      </div>
    </>
  )
}

/**
 * The bot's connectors, one row per workspace, org or app: the bot page's Connectors tab and the
 * Connectors page of its settings.
 */
export function BotConnectorsSection({ bot }: { bot: Bot }): React.JSX.Element {
  const t = useTranslate()
  const webhooks = useWebhooksConnector(bot)
  const inventory = useBotConnectorInventory(bot, 'apps')
  // Only locally-hosted connectors remain: webhook links and tool apps.
  const entries = inventory.entries.filter(
    (entry): entry is RetainedConnectorEntry =>
      entry.kind === 'app' || (entry.kind === 'webhooks' && webhooks === 'added')
  )
  const page = useBotConnectorPage(
    bot,
    entries,
    webhooks === null ? [...inventory.unresolved, 'webhooks'] : inventory.unresolved
  )
  // Keyed by host and bot too, so showing another bot gives each of its rows a fresh mount.
  const rows = entries.map((entry) => (
    <BotConnectorEntryRow key={botConnectorRowKey(bot, entry.key)} bot={bot} entry={entry} />
  ))
  const onKeyDown = (event: React.KeyboardEvent): void => {
    // Esc from within the page (not a menu or dialog it opened, which take their own) goes back.
    if (
      event.key === 'Escape' &&
      page !== null &&
      !event.defaultPrevented &&
      event.target instanceof Node &&
      event.currentTarget.contains(event.target)
    ) {
      event.preventDefault()
      openBotConnectorPage(null)
    }
  }
  return entries.length === 0 ? (
    <section className="flex flex-col gap-0.5">
      <NoConnectors bot={bot} />
    </section>
  ) : (
    <section className="flex flex-col gap-0.5" onKeyDown={onKeyDown}>
      <BotConnectorList
        title={t('settings.bots.connectors', 'Connectors')}
        onAdd={null}
        page={page}
      >
        <BotConnectorPageShown.Provider value={page}>{rows}</BotConnectorPageShown.Provider>
      </BotConnectorList>
    </section>
  )
}
