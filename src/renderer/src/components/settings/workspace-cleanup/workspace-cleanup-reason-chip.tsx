import {
  Bot,
  CalendarClock,
  Clock,
  GitCommitHorizontal,
  GitMerge,
  Network,
  type LucideIcon
} from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import {
  WorkspaceCleanupMetadataChip,
  WorkspaceCleanupMetadataText
} from '@/components/workspace-cleanup/candidate-list/workspace-cleanup-metadata-chip'
import type { WorkspaceCleanupRuleReason } from '../../../../../shared/workspace-cleanup/workspace-cleanup-evaluation'
import { formatCleanupRuleReasonBadge } from './workspace-cleanup-run-labels'

const REASON_ICONS: Record<WorkspaceCleanupRuleReason, LucideIcon> = {
  'bot-workspace': Bot,
  merged: GitMerge,
  unchanged: GitCommitHorizontal,
  inactive: Clock,
  'automation-run': CalendarClock,
  'orchestration-worker': Network
}

// Merged keeps its review tone; the shared review-state presentation went with the GitHub integration.
const MERGED_TONE_CLASS_NAME =
  'border-review-merged-surface/30 bg-review-merged-surface/10 text-review-merged dark:text-review-merged-dark'

/** The rule that removes, or would remove, a workspace. */
export function WorkspaceCleanupReasonChip({
  reason,
  prNumber,
  wrap
}: {
  reason: WorkspaceCleanupRuleReason
  /** The merged pull request, when the host read one. */
  prNumber?: number
  wrap?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const badge = formatCleanupRuleReasonBadge(reason, t)
  const label =
    reason === 'merged' && prNumber !== undefined
      ? t('components.settings.workspaceCleanup.reason.mergedNumber', '{{label}} · #{{number}}', {
          label: badge,
          number: prNumber
        })
      : badge
  if (wrap && reason !== 'merged') {
    // Why: a wrapped neutral reason reads as plain text, like a kept reason; a box around several
    // lines read as a field. Merged keeps its tone chip.
    return (
      <WorkspaceCleanupMetadataText
        icon={REASON_ICONS[reason] ?? Clock}
        label={label}
        value={label}
        wrap
      />
    )
  }
  return (
    <WorkspaceCleanupMetadataChip
      icon={REASON_ICONS[reason] ?? Clock}
      label={label}
      value={label}
      toneClassName={reason === 'merged' ? MERGED_TONE_CLASS_NAME : undefined}
      wrap={wrap}
    />
  )
}
