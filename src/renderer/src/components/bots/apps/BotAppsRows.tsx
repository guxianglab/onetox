import React from 'react'
import { Link2, Plus, Webhook } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { BotAppLogo, BotAppRow, BotAppRowButton } from './BotAppRow'
import { botAppCategoryName, type BotAppCategory } from './bot-app-catalog'

/** A connected row's action: the bot's Connectors tab. */
export function ManageButton({
  name,
  onClick
}: {
  name: string
  onClick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <BotAppRowButton
      aria-label={t('bots.connectors.manageNamed', 'Manage {{name}}', { name })}
      onClick={onClick}
      className="min-w-0 shrink"
    >
      <span className="truncate">{t('bots.connectors.manage', 'Manage')}</span>
    </BotAppRowButton>
  )
}

/** Add apps' own entries: an app by URL, and Webhooks. */
export type CustomApp = { id: 'url' | 'webhooks'; name: string; line: string; added: boolean }

export function useCustomApps(webhooks: 'off' | 'available' | 'added'): CustomApp[] {
  const t = useTranslate()
  return [
    {
      id: 'url',
      name: t('bots.apps.addByUrl', 'Add by URL'),
      line: t('bots.apps.custom.rowLine', 'Any MCP server'),
      added: false
    },
    ...(webhooks === 'off'
      ? []
      : [
          {
            id: 'webhooks' as const,
            name: t('bots.webhooks.name', 'Webhooks'),
            line: t('bots.apps.webhooks.line', 'Events from any tool or script'),
            added: webhooks === 'added'
          }
        ])
  ]
}

export function CustomAppRow({
  app,
  onOpen,
  onManage
}: {
  app: CustomApp
  onOpen: (id: CustomApp['id']) => void
  onManage: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <BotAppRow
      logo={
        app.id === 'url' ? (
          <BotAppLogo plain icon={<Link2 className="size-5" />} size="catalog" />
        ) : (
          <BotAppLogo icon={<Webhook className="size-5" />} size="catalog" />
        )
      }
      added={app.added}
      name={app.name}
      line={app.line}
      action={
        app.added ? (
          <ManageButton name={app.name} onClick={onManage} />
        ) : app.id === 'url' ? (
          <BotAppRowButton
            aria-label={t('bots.apps.custom.title', 'Add an app by URL')}
            onClick={() => onOpen('url')}
          >
            {t('bots.apps.add', 'Add')}
          </BotAppRowButton>
        ) : (
          <BotAppRowButton
            aria-label={t('bots.apps.setUpNamed', 'Set up {{name}}', { name: app.name })}
            onClick={() => onOpen('webhooks')}
          >
            {t('bots.apps.setUp', 'Set up')}
          </BotAppRowButton>
        )
      }
    />
  )
}

/** Nothing matches: Clear search and Add by URL, or, inside a narrower list, Search all apps. */
export function BotAppsNoMatch({
  where,
  query,
  botName,
  onClear,
  onSearchAll,
  onAddByUrl
}: {
  where: 'all' | 'mine' | BotAppCategory
  query: string
  botName: string
  onClear: () => void
  onSearchAll: () => void
  onAddByUrl: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const shown = query.trim()
  return (
    <div className="flex flex-col items-center gap-3.5 px-3 pt-12 pb-3 text-center text-sm text-muted-foreground">
      {where === 'all'
        ? t('bots.apps.noMatch', 'No app matches “{{query}}”.', { query: shown })
        : where === 'mine'
          ? t('bots.apps.noMatchMine', 'Nothing on {{bot}} matches “{{query}}”.', {
              bot: botName,
              query: shown
            })
          : t('bots.apps.noMatchCategory', 'Nothing in {{category}} matches “{{query}}”.', {
              category: botAppCategoryName(where),
              query: shown
            })}
      {where === 'all' ? (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onClear}>
            {t('bots.connectors.clearSearch', 'Clear search')}
          </Button>
          <Button variant="ghost" size="sm" onClick={onAddByUrl}>
            <Plus />
            {t('bots.apps.addByUrl', 'Add by URL')}
          </Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" onClick={onSearchAll}>
          {t('bots.apps.searchAll', 'Search all apps')}
        </Button>
      )}
    </div>
  )
}
