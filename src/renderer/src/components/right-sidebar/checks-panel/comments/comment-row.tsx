import type React from 'react'
import { cn } from '@/lib/class-names'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import { reviewCommentMarkdown } from './review-comment-markdown'
import { isBotPRComment } from '../../../../../../shared/source-control/review-comments/pr-comment-audience'
import type { PRComment } from '../../../../../../shared/source-control/hosted-review/comment-types'
import type { PRCommentGroupActionState } from '@/lib/source-control/review/comments/pr-comment-action-state'
import type { PRCommentPresentationClasses } from './pr-comment-presentation'
import { formatPrCommentRelativeTime } from '../../../../../../shared/source-control/review-comments/pr-comment-time'
import { useTranslate } from '@/i18n/use-translate'
import {
  buildCopyText,
  CommentLocationLabel,
  CommentMoreMenu,
  CopyButton,
  PRCommentActionBadge,
  QueueForAgentButton,
  ResolveButton
} from './comment-controls'

export function CommentRow({
  comment,
  botAuthorOverrides,
  isReply,
  showResolve,
  selectionControl,
  actionState,
  isQueued,
  presentation,
  now,
  onResolve,
  onQueueForAgent,
  onOpenLocation
}: {
  comment: PRComment
  botAuthorOverrides: ReadonlySet<string>
  isReply: boolean
  showResolve: boolean
  selectionControl?: React.ReactNode
  actionState: PRCommentGroupActionState
  isQueued: boolean
  presentation: PRCommentPresentationClasses
  now: number
  onResolve?: (threadId: string, resolve: boolean) => boolean | Promise<boolean>
  onQueueForAgent?: () => void
  onOpenLocation?: (path: string, line: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const automated = isBotPRComment(comment, botAuthorOverrides)
  const relativeTime = formatPrCommentRelativeTime(comment.createdAt, now)

  const authorAvatar = comment.authorAvatarUrl ? (
    <img
      src={comment.authorAvatarUrl}
      alt={comment.author}
      className={cn(isReply ? presentation.avatarReply : presentation.avatar)}
    />
  ) : (
    <div className={cn(isReply ? presentation.avatarReply : presentation.avatar)} aria-hidden />
  )

  const authorName = (
    <span className={cn(presentation.author, comment.isResolved && presentation.authorResolved)}>
      {comment.author}
    </span>
  )
  const queueButton =
    !isReply && onQueueForAgent ? <QueueForAgentButton onQueueForAgent={onQueueForAgent} /> : null

  const hoverActions = (
    <div className="flex items-center gap-0.5 can-hover:opacity-0 group-hover/comment:opacity-100 transition-opacity">
      {showResolve &&
        comment.threadId != null &&
        onResolve &&
        (actionState === 'open' || actionState === 'resolved') && (
          <ResolveButton
            threadId={comment.threadId}
            isResolved={comment.isResolved ?? false}
            onResolve={onResolve}
          />
        )}
      <CopyButton text={buildCopyText(comment)} />
      <CommentMoreMenu
        comment={comment}
        botAuthorOverrides={botAuthorOverrides}
        onQueueForAgent={!isReply ? onQueueForAgent : undefined}
      />
    </div>
  )

  const commentActions = (
    <div className="flex shrink-0 items-center gap-0.5">
      {presentation.useCardLayout ? null : queueButton}
      {hoverActions}
    </div>
  )

  const cardMetaRow =
    presentation.useCardLayout && !isReply ? (
      <div
        className={
          selectionControl
            ? presentation.commentHeaderMetaWithSelection
            : presentation.commentHeaderMeta
        }
      >
        {relativeTime ? <span>{relativeTime}</span> : null}
        {automated ? (
          <span className={presentation.botBadge}>
            {t('auto.components.right.sidebar.checks.panel.content.2ba0a32bdd', 'bot')}
          </span>
        ) : null}
        <CommentLocationLabel
          comment={comment}
          className={presentation.pathBadge}
          onOpenLocation={onOpenLocation}
        />
        <PRCommentActionBadge
          actionState={actionState}
          isQueued={isQueued}
          presentation={presentation}
        />
        {onQueueForAgent ? (
          <QueueForAgentButton
            className="ml-auto can-hover:opacity-0 group-hover/comment:opacity-100 group-focus-within/comment:opacity-100"
            onQueueForAgent={onQueueForAgent}
          />
        ) : null}
      </div>
    ) : null

  const authorLine =
    presentation.useCardLayout && !isReply ? (
      <>
        <div className={presentation.commentHeaderPrimary}>
          {selectionControl}
          {authorAvatar}
          {authorName}
          {commentActions}
        </div>
        {cardMetaRow}
      </>
    ) : (
      <>
        {selectionControl}
        {authorAvatar}
        {authorName}
        {relativeTime ? (
          <span className={presentation.time} aria-hidden={presentation.time === 'hidden'}>
            {presentation.useCardLayout ? `· ${relativeTime}` : relativeTime}
          </span>
        ) : null}
        {automated && (
          <span className={presentation.botBadge}>
            {t('auto.components.right.sidebar.checks.panel.content.2ba0a32bdd', 'bot')}
          </span>
        )}
        {!isReply && (
          <CommentLocationLabel
            comment={comment}
            className={presentation.pathBadge}
            onOpenLocation={onOpenLocation}
          />
        )}
        {!isReply ? (
          <PRCommentActionBadge
            actionState={actionState}
            isQueued={isQueued}
            presentation={presentation}
          />
        ) : null}
        <div className="flex-1" />
        {commentActions}
      </>
    )

  return (
    <div
      className={cn(
        'group/comment min-w-0',
        presentation.commentRow,
        isReply && presentation.commentRowReply,
        comment.isResolved && presentation.resolvedContainer
      )}
    >
      <div className="min-w-0">
        <div
          className={cn(
            isReply && presentation.useCardLayout
              ? presentation.commentHeaderReply
              : presentation.commentHeader
          )}
        >
          {authorLine}
        </div>
        <div className={isReply ? presentation.commentBodyReply : presentation.commentBody}>
          <CommentMarkdown
            content={comment.body}
            className={presentation.commentBodyMarkdown}
            extension={reviewCommentMarkdown}
          />
        </div>
      </div>
    </div>
  )
}
