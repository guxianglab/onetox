import React from 'react'
import {
  AlertTriangle,
  CircleCheck,
  CircleX,
  LoaderCircle,
  CircleDashed,
  CircleMinus,
  GitPullRequest
} from 'lucide-react'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { PRInfo } from '../../../../../../shared/source-control/hosted-review/pull-request-types'
import type {
  PRCheckDetail,
  PRCheckJob
} from '../../../../../../shared/source-control/hosted-review/check-types'

export const PullRequestIcon = GitPullRequest

export function checkPresentationKey(check: PRCheckDetail): string {
  if (check.gitlabAllowedFailure === true && check.conclusion === 'neutral') {
    return 'gitlabAllowedFailure'
  }
  return check.conclusion ?? (check.status === 'completed' ? 'neutral' : 'pending')
}

function checkConclusion(check: PRCheckDetail): NonNullable<PRCheckDetail['conclusion']> {
  return check.conclusion ?? (check.status === 'completed' ? 'neutral' : 'pending')
}

export function getCheckStatusLabel(check: PRCheckDetail, t: Translate = translate): string {
  if (check.gitlabAllowedFailure === true && check.conclusion === 'neutral') {
    return t('checks.gitlabAllowedFailure', 'Allowed to fail')
  }
  const conclusion = checkConclusion(check)
  if (conclusion === 'success') {
    return t('auto.components.github.prCheckPresentation.successful', 'Successful')
  }
  if (conclusion === 'failure') {
    return t('auto.components.editor.CheckRunDetailsPanel.4c8e1b2d73', 'Failed')
  }
  if (conclusion === 'cancelled') {
    return t('auto.components.editor.CheckRunDetailsPanel.91a4c7e2b0', 'Cancelled')
  }
  if (conclusion === 'timed_out') {
    return t('auto.components.editor.CheckRunDetailsPanel.2f6d8a1c45', 'Timed out')
  }
  if (conclusion === 'action_required') {
    return t('auto.components.editor.CheckRunDetailsPanel.actionRequired', 'Action required')
  }
  if (conclusion === 'neutral') {
    return t('auto.components.editor.CheckRunDetailsPanel.5a1c8e3d67', 'Neutral')
  }
  if (conclusion === 'skipped') {
    return t('auto.components.editor.CheckRunDetailsPanel.7b3e9d4f12', 'Skipped')
  }
  if (check.status === 'queued') {
    return t('auto.components.right.sidebar.checks.panel.content.b4e8a1c902', 'Queued')
  }
  if (check.status === 'in_progress') {
    return t('auto.components.github.prCheckPresentation.inProgress', 'In progress')
  }
  return t('auto.components.editor.CheckRunDetailsPanel.3d9f2b8e14', 'Pending')
}

export function isGitLabAllowedFailureJob(check: PRCheckDetail, job: PRCheckJob): boolean {
  return (
    check.gitlabAllowedFailure === true &&
    check.conclusion === 'neutral' &&
    job.conclusion === 'neutral' &&
    check.gitlabJobId !== undefined &&
    job.id === check.gitlabJobId
  )
}

export const CHECK_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  gitlabAllowedFailure: AlertTriangle,
  success: CircleCheck,
  failure: CircleX,
  pending: LoaderCircle,
  cancelled: CircleX,
  skipped: CircleMinus,
  neutral: CircleDashed,
  timed_out: CircleX,
  action_required: AlertTriangle,
  stale: CircleDashed
}

export const CHECK_COLOR: Record<string, string> = {
  gitlabAllowedFailure: 'text-amber-500',
  success: 'text-emerald-500',
  failure: 'text-rose-500',
  pending: 'text-amber-500',
  cancelled: 'text-muted-foreground/60',
  skipped: 'text-muted-foreground/60',
  neutral: 'text-muted-foreground',
  timed_out: 'text-rose-500',
  action_required: 'text-amber-500',
  stale: 'text-muted-foreground'
}

export function prStateColor(state: PRInfo['state']): string {
  switch (state) {
    case 'merged':
      return 'bg-purple-500/15 text-purple-500 border-purple-500/20'
    case 'closed':
      return 'bg-destructive/10 text-destructive border-destructive/20'
    case 'draft':
      return 'bg-muted text-muted-foreground/70 border-border'
    case 'open':
      return 'bg-emerald-500/15 text-emerald-500 border-emerald-500/20'
  }
}
