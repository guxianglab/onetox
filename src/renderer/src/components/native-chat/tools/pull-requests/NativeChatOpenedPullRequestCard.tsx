import { GitPullRequest } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { NativeChatOpenedPullRequest } from '../../../../../../shared/native-chat/tools/native-chat-opened-pull-requests'
import { NATIVE_CHAT_OPENED_PULL_REQUESTS_SETTING_SECTION_ID } from '../../../settings/chat/native-chat-opened-pull-requests-setting-target'
import { NativeChatCardHideButton } from '../../messages/disclosure/NativeChatCardHideButton'
import { NativeChatEventRow } from '../../messages/events/NativeChatEventRow'
import { useNativeChatLinkClick } from '../../links/actions/native-chat-link-click-context'

/** `orca#3`, or `owner/other#5` for another repo than the chat's own. */
function pullRequestName(pullRequest: NativeChatOpenedPullRequest): string {
  return pullRequest.provider === 'github'
    ? `${pullRequest.slug.repo}#${pullRequest.number}`
    : `${pullRequest.slug.path.split('/').at(-1)}!${pullRequest.number}`
}

function OpenedPullRequestRow({
  pullRequest
}: {
  pullRequest: NativeChatOpenedPullRequest
}): React.JSX.Element {
  const onLinkClick = useNativeChatLinkClick()
  return (
    <a
      href={pullRequest.url}
      onClick={(event) => {
        if (onLinkClick) {
          onLinkClick(event, pullRequest.url)
        }
      }}
      className="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 text-chat-foreground no-underline hover:bg-chat-code-surface"
    >
      <GitPullRequest aria-hidden className="size-3.5 shrink-0 text-chat-foreground-faint" />
      <span className="min-w-0 flex-1 truncate">{pullRequestName(pullRequest)}</span>
    </a>
  )
}

/** "Opened orca#3": one pull request, its name opening it. */
function OneOpenedPullRequest({
  pullRequest,
  action,
  timestamp
}: {
  pullRequest: NativeChatOpenedPullRequest
  action: React.ReactNode
  timestamp?: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const onLinkClick = useNativeChatLinkClick()
  return (
    <NativeChatEventRow
      icon={<GitPullRequest aria-hidden className="size-3.5" />}
      action={action}
      timestamp={timestamp}
    >
      <span className="flex min-w-0 items-center">
        <a
          href={pullRequest.url}
          onClick={(event) => onLinkClick?.(event, pullRequest.url)}
          className="shrink-0 rounded-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {t('components.native-chat.openedPullRequests.one', 'Opened {{name}}', {
            name: pullRequestName(pullRequest)
          })}
        </a>
      </span>
    </NativeChatEventRow>
  )
}

/** "Opened orca#3": the pull requests a turn's own commands opened; several open into one list. */
export function NativeChatOpenedPullRequestCard({
  pullRequests,
  timestamp
}: {
  pullRequests: readonly NativeChatOpenedPullRequest[]
  /** The turn's time, on the row's edge with every other status row's. */
  timestamp?: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const [first] = pullRequests
  const hide = (
    <NativeChatCardHideButton
      inline
      ariaLabel={t(
        'components.native-chat.openedPullRequests.hide',
        "Don't show opened pull requests"
      )}
      updates={{ nativeChatOpenedPullRequests: false }}
      settingSectionId={NATIVE_CHAT_OPENED_PULL_REQUESTS_SETTING_SECTION_ID}
      hiddenMessage={t(
        'components.native-chat.openedPullRequests.hidden',
        "Orca won't show opened pull requests anymore"
      )}
    />
  )
  if (pullRequests.length === 1 && first) {
    return <OneOpenedPullRequest pullRequest={first} action={hide} timestamp={timestamp} />
  }
  const heading = t(
    'components.native-chat.openedPullRequests.many',
    'Opened {{count}} pull requests',
    { count: pullRequests.length, defaultValue_one: 'Opened {{count}} pull request' }
  )
  return (
    <NativeChatEventRow
      icon={<GitPullRequest aria-hidden className="size-3.5" />}
      label={heading}
      action={hide}
      timestamp={timestamp}
      disclosureKey={`opened-pull-requests:${pullRequests.map((entry) => `${entry.provider}:${entry.number}`).join(',')}`}
      clampDetails={false}
      details={
        <div className="-mx-1 space-y-0.5">
          {pullRequests.map((pullRequest, index) => (
            <OpenedPullRequestRow
              key={`${pullRequest.provider}:${pullRequest.url}:${index}`}
              pullRequest={pullRequest}
            />
          ))}
        </div>
      }
    >
      {heading}
    </NativeChatEventRow>
  )
}
