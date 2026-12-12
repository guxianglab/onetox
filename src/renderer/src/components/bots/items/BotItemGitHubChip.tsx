import { useTranslate } from '@/i18n/use-translate'
import { NativeChatLinkPeek } from '@/components/native-chat/links/previews/NativeChatLinkPeek'
import { hasGitHubLinkPeek } from '@/components/native-chat/links/previews/NativeChatGitHubLinkPeek'
import { NativeChatLinkPeekContext } from '@/components/native-chat/links/previews/native-chat-link-peek-context'
import type { BotItemGitHubRow } from '../../../../../shared/bots/bot-item-link-rows'
import { BotItemChipButton } from './BotItemChipButton'
import { gitHubIcon, useOpenWeb } from './BotItemLinks'
import { useContext } from 'react'

/** A PR or issue chip: the link card a chat's link shows, opening below the chip so a second line's
 *  card leaves the first line in view; the tooltip otherwise. */
export function BotItemGitHubChip({ row }: { row: BotItemGitHubRow }): React.JSX.Element {
  const t = useTranslate()
  const openWeb = useOpenWeb()
  const card = hasGitHubLinkPeek(useContext(NativeChatLinkPeekContext), row.url)
  const label =
    row.title ??
    (row.type === 'pr'
      ? t('bots.items.link.pr', 'PR #{{number}}', { number: row.number })
      : t('bots.items.link.issue', 'Issue #{{number}}', {
          number: row.number
        }))
  const chip = (
    <BotItemChipButton
      icon={gitHubIcon(row)}
      label={label}
      suffix={row.title ? `#${row.number}` : null}
      tip={row.repo}
      tooltip={!card}
      onClick={(event) => openWeb(row.url, event)}
    />
  )
  return card ? (
    // Below the chip, as a chat link's card opens, so it covers no other row.
    <NativeChatLinkPeek href={row.url} side="bottom">
      {chip}
    </NativeChatLinkPeek>
  ) : (
    chip
  )
}
