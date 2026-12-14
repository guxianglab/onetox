import React from 'react'
import { Link2, Plus } from 'lucide-react'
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

/** Add apps' own entries: an app by URL. */
export type CustomApp = { id: 'url'; name: string; line: string; added: boolean }

export function useCustomApps(): CustomApp[] {
  const t = useTranslate()
  return [
    {
      id: 'url',
      name: t('bots.apps.addByUrl', 'Add by URL'),
      line: t('bots.apps.custom.rowLine', 'Any MCP server'),
      added: false
    }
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
      logo={<BotAppLogo plain icon={<Link2 className="size-5" />} size="catalog" />}
      added={app.added}
      name={app.name}
      line={app.line}
      action={
        app.added ? (
          <ManageButton name={app.name} onClick={onManage} />
        ) : (
          <BotAppRowButton
            aria-label={t('bots.apps.custom.title', 'Add an app by URL')}
            onClick={() => onOpen('url')}
          >
            {t('bots.apps.add', 'Add')}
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
