import { useTranslate } from '@/i18n/use-translate'
import type { BotItemGitHubRow } from '../../../../../shared/bots/bot-item-link-rows'
import { BotItemChipButton } from './BotItemChipButton'
import { gitHubIcon, useOpenWeb } from './BotItemLinks'

/** A PR or issue chip: the tooltip carries the repo; the hover card went with GitHub previews. */
export function BotItemGitHubChip({ row }: { row: BotItemGitHubRow }): React.JSX.Element {
  const t = useTranslate()
  const openWeb = useOpenWeb()
  const label =
    row.title ??
    (row.type === 'pr'
      ? t('bots.items.link.pr', 'PR #{{number}}', { number: row.number })
      : t('bots.items.link.issue', 'Issue #{{number}}', {
          number: row.number
        }))
  return (
    <BotItemChipButton
      icon={gitHubIcon(row)}
      label={label}
      suffix={row.title ? `#${row.number}` : null}
      tip={row.repo}
      onClick={(event) => openWeb(row.url, event)}
    />
  )
}
