// An item's links, one row layout for all: workers as the Chats tab draws them, then PRs and issues,
// other links, files. Every link opens on click or Enter: web links as the workspace card's
// linked PR does (the link setting's popover or browser), files in OneTox's editor, only from the bot's folder.
import { CircleDot, FileText, GitPullRequest, Hourglass, Link2 } from 'lucide-react'
import { useMemo, useState, type MouseEvent, type ReactNode, type Ref } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { HoverScrollText } from '@/components/hover-scroll-text'
import { useNativeChatLinkClick } from '@/components/native-chat/links/actions/native-chat-link-click-context'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotItemLinkView } from '../../../../../shared/bots/bot-items'
import { ActivityRowButton } from '../ActivityRowButton'
import { BotAppBrandLogo } from '../apps/BotAppBrandLogo'
import { BotChatTreeWorkerRow } from '../BotChatTreeWorkerRow'
import { useBotGroupFileContexts } from '../BotGroupTranscriptOwner'
import {
  BOT_ITEM_LINK_ROWS,
  botItemLinkPage,
  botItemWorkerRow,
  type BotItemGitHubRow,
  type BotItemLinkRow
} from '../../../../../shared/bots/bot-item-link-rows'
import { openBotItemFile, type BotItemFileContext } from './bot-item-file-open'
import { itemAutomationLabel, useItemAutomation } from './ItemAutomationChip'

const noFolders: never[] = []

/** One line per link; what a second line would say (domain, folder, repo, state) is on hover. */
function LinkRow({
  tip,
  viewportRef,
  ...row
}: React.ComponentProps<typeof ActivityRowButton> & {
  tip?: string
  viewportRef?: Ref<HTMLDivElement>
}): React.JSX.Element {
  const line = (
    <div
      ref={viewportRef}
      className={cn('flex w-full min-w-0 rounded-sm', !row.disabled && 'hover:bg-accent')}
    >
      <ActivityRowButton nested={{ settled: false }} {...row} />
    </div>
  )
  if (!tip) {
    return line
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{line}</TooltipTrigger>
      <TooltipContent side="bottom" align="start">
        {tip}
      </TooltipContent>
    </Tooltip>
  )
}

/** A title, then a muted label beside it that stays whole. */
function TitleWithLabel({
  title,
  label,
  muted
}: {
  title: ReactNode
  label: ReactNode
  muted?: boolean
}): React.JSX.Element {
  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <HoverScrollText className={cn(muted && 'text-muted-foreground')}>{title}</HoverScrollText>
      {label ? (
        <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">{label}</span>
      ) : null}
    </span>
  )
}

/** A long host and path loses its middle, so the last path segment stays readable. */
function MiddleTruncated({ text }: { text: string }): React.JSX.Element {
  const cut = text.lastIndexOf('/') + 1
  return (
    <span className="flex min-w-0">
      <span className="min-w-0 truncate">{text.slice(0, cut)}</span>
      <span className="max-w-[60%] shrink-0 truncate">{text.slice(cut)}</span>
    </span>
  )
}

/** The item view's link handler: the workspace card's popover and destinations, from the bot's folder. A
 *  click it leaves alone (a plain click when the setting opens nothing) goes to the system browser, as the
 *  workspace card's link falls through to its anchor. */
export function useOpenWeb(): (url: string, event: MouseEvent<HTMLElement>) => void {
  const onLinkClick = useNativeChatLinkClick()
  return (url, event) => {
    if (!onLinkClick) {
      openAppHttpLink(url, { event })
      return
    }
    onLinkClick(event, url)
    if (!event.defaultPrevented) {
      openAppHttpLink(url, { event, destination: 'system' })
    }
  }
}

/** Shape says the state: a PR's icon, an issue's dot. */
export function gitHubIcon(row: BotItemGitHubRow): React.JSX.Element {
  const Icon = row.type === 'pr' ? GitPullRequest : CircleDot
  return <Icon className="size-3.5 text-muted-foreground" />
}

function GitHubRow({ row }: { row: BotItemGitHubRow }): React.JSX.Element {
  const t = useTranslate()
  const openWeb = useOpenWeb()
  const where = `${row.showRepo ? row.repo : ''}#${row.number}`
  const tip = row.repo
  const name =
    row.title ??
    (row.type === 'pr'
      ? t('bots.items.link.pr', 'PR #{{number}}', {
          number: row.number
        })
      : t('bots.items.link.issue', 'Issue #{{number}}', {
          number: row.number
        }))
  const line = (
    <LinkRow
      icon={gitHubIcon(row)}
      title={
        <TitleWithLabel
          title={name}
          label={row.title ? where : row.showRepo ? row.repo : null}
          muted={!row.title}
        />
      }
      tip={tip}
      onClick={(event) => openWeb(row.url, event)}
    />
  )
  return line
}
function WebRow({ row }: { row: Extract<BotItemLinkRow, { kind: 'web' }> }): React.JSX.Element {
  const openWeb = useOpenWeb()
  return (
    <LinkRow
      icon={
        row.brand ? (
          <BotAppBrandLogo app={{ id: row.brand }} size="xs" />
        ) : (
          <Link2 className="size-3.5 text-muted-foreground" />
        )
      }
      title={<MiddleTruncated text={row.title} />}
      tip={row.tip}
      onClick={(event) => openWeb(row.url, event)}
    />
  )
}

function Row({
  bot,
  chat,
  row,
  fileContext
}: {
  bot: Bot
  chat: string
  row: BotItemLinkRow
  fileContext: BotItemFileContext | undefined
}): React.JSX.Element {
  const t = useTranslate()
  switch (row.kind) {
    case 'worker':
      return <BotChatTreeWorkerRow bot={bot} worker={botItemWorkerRow(row.link)} chat={chat} />
    case 'github':
      return <GitHubRow row={row} />
    case 'server-pr':
      return (
        <LinkRow
          icon={<GitPullRequest className="size-3.5 text-muted-foreground" />}
          title={
            <span className="text-muted-foreground">
              {t('bots.items.link.serverPr', 'PR not shown for server work yet')}
            </span>
          }
          disabled
        />
      )
    case 'web':
      return <WebRow row={row} />
    case 'file':
      return (
        <LinkRow
          icon={<FileText className="size-3.5 text-muted-foreground" />}
          title={<HoverScrollText>{row.name}</HoverScrollText>}
          tip={row.path}
          disabled={!fileContext}
          onClick={() => {
            if (fileContext) {
              void openBotItemFile(row.path, fileContext)
            }
          }}
        />
      )
    case 'automation':
      return <AutomationRow bot={bot} row={row} />
  }
}

function AutomationRow({
  bot,
  row
}: {
  bot: Bot
  row: Extract<BotItemLinkRow, { kind: 'automation' }>
}): React.JSX.Element {
  const t = useTranslate()
  const { facts } = useItemAutomation(bot, row.ref)
  return (
    <LinkRow
      icon={<Hourglass className="size-3.5 text-muted-foreground" />}
      title={itemAutomationLabel(row, facts, t)}
      tip={t('bots.items.link.automationOn', 'Will wake the agent for this item')}
    />
  )
}

export function BotItemLinks({
  bot,
  links,
  chat
}: {
  bot: Bot
  links: readonly BotItemLinkView[]
  /** The item's chat, as the worker row's hover card names it. */
  chat: string
}): React.JSX.Element {
  return <BotItemLinkRowList bot={bot} links={links} chat={chat} />
}

/** An item's links as rows, newest page first; each Show more adds the next older page. */
export function BotItemLinkRowList({
  bot,
  links,
  chat
}: {
  bot: Bot
  links: readonly BotItemLinkView[]
  chat: string
}): React.JSX.Element {
  const t = useTranslate()
  const fileContext = useBotItemFileContext(bot)
  const [shown, setShown] = useState(BOT_ITEM_LINK_ROWS)
  const { rows, more } = useMemo(() => botItemLinkPage(links, shown), [links, shown])
  return (
    <div className="flex flex-col">
      {rows.map((row) => (
        <Row key={row.key} bot={bot} chat={chat} row={row} fileContext={fileContext} />
      ))}
      {more > 0 ? (
        <button
          type="button"
          className="self-start px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
          onClick={() => setShown(shown + BOT_ITEM_LINK_ROWS)}
        >
          {t('bots.items.group.showMore', 'Show {{count}} more', { count: more })}
        </button>
      ) : null}
    </div>
  )
}

/** Files open only inside the bot's own folder. */
export function useBotItemFileContext(bot: Bot): BotItemFileContext | undefined {
  return useBotGroupFileContexts(noFolders, bot, '').get(bot.id)
}
