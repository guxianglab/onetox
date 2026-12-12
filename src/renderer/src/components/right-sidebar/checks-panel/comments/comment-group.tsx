import React from 'react'
import { Sparkles } from 'lucide-react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from '@/components/ui/accordion'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { cn } from '@/lib/class-names'
import {
  getPRCommentGroupSurfaceClasses,
  type PRCommentPresentationClasses
} from './pr-comment-presentation'
import {
  getPRCommentGroupId,
  type PRCommentGroup
} from '../../../../../../shared/source-control/review-comments/pr-comment-groups'
import type { PRCommentGroupActionState } from '@/lib/source-control/review/comments/pr-comment-action-state'
import { CommentRow } from './comment-row'
import { useTranslate } from '@/i18n/use-translate'

export function PRCommentGroupView({
  group,
  botAuthorOverrides,
  selectionControl: _selectionControl,
  actionState,
  isQueued,
  now,
  presentation,
  onResolve,
  onQueueForAgent,
  onOpenLocation
}: {
  group: PRCommentGroup
  botAuthorOverrides: ReadonlySet<string>
  selectionControl?: React.ReactNode
  actionState: PRCommentGroupActionState
  isQueued: boolean
  now: number
  presentation: PRCommentPresentationClasses
  onResolve?: (threadId: string, resolve: boolean) => boolean | Promise<boolean>
  onQueueForAgent?: () => void
  onOpenLocation?: (path: string, line: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const surfaceClassName = cn(
    getPRCommentGroupSurfaceClasses(presentation, actionState, {
      queued: isQueued
    }),
    group.kind === 'standalone' ? presentation.groupStandalone : presentation.groupThread
  )
  const sharedRowProps = {
    botAuthorOverrides,
    actionState,
    isQueued,
    now,
    presentation,
    onResolve,
    onQueueForAgent,
    onOpenLocation
  }

  const content =
    group.kind === 'standalone' ? (
      <div className={surfaceClassName} data-testid="pr-comment-group">
        <CommentRow
          comment={group.comment}
          isReply={false}
          showResolve={false}
          {...sharedRowProps}
        />
      </div>
    ) : (
      <div className={surfaceClassName} data-testid="pr-comment-group">
        <CommentRow comment={group.root} isReply={false} showResolve={true} {...sharedRowProps} />
        {group.replies.length > 0 && (
          <div className={presentation.repliesContainer}>
            {group.replies.map((reply) => (
              <React.Fragment key={reply.id}>
                <CommentRow
                  {...sharedRowProps}
                  comment={reply}
                  isReply={true}
                  showResolve={false}
                  isQueued={false}
                  now={now}
                />
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    )

  if (!onQueueForAgent) {
    return content
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{content}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => onQueueForAgent()}>
          <Sparkles />
          {t('auto.components.right.sidebar.checks.panel.content.f8a2c91d04', 'Queue for agent')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

export function ResolvedCommentGroupsSection({
  groups,
  botAuthorOverrides,
  now,
  presentation,
  onResolve,
  onOpenLocation
}: {
  groups: PRCommentGroup[]
  botAuthorOverrides: ReadonlySet<string>
  now: number
  presentation: PRCommentPresentationClasses
  onResolve?: (threadId: string, resolve: boolean) => boolean | Promise<boolean>
  onOpenLocation?: (path: string, line: number) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (groups.length === 0) {
    return null
  }
  return (
    <div className={presentation.resolvedSection}>
      <Accordion type="single" collapsible>
        <AccordionItem value="resolved-all" className="border-b-0">
          <AccordionTrigger className={presentation.resolvedSectionTrigger}>
            <span className="min-w-0 truncate">
              {t(
                'auto.components.right.sidebar.checks.panel.content.e8b4c1a903',
                'Resolved · {{value0}}',
                { value0: groups.length }
              )}
            </span>
          </AccordionTrigger>
          <AccordionContent className={presentation.resolvedSectionContent}>
            {groups.map((group) => (
              <PRCommentGroupView
                key={getPRCommentGroupId(group)}
                group={group}
                botAuthorOverrides={botAuthorOverrides}
                now={now}
                actionState="resolved"
                isQueued={false}
                presentation={presentation}
                onResolve={onResolve}
                onOpenLocation={onOpenLocation}
              />
            ))}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
