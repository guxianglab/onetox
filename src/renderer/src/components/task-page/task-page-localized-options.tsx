import { Gitlab } from 'lucide-react'

import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import type { GitLabMRInvolvement } from '../../../../shared/gitlab/gitlab-types'
import type { TaskProvider } from '../../../../shared/work-items/task-providers'

export type GitLabTaskFilter = 'opened' | 'merged' | 'closed' | 'all'
export type GitLabIssueFilter = 'opened' | 'assigned-to-me'

export type SourceOption = {
  id: TaskProvider
  label: string
  Icon: (props: { className?: string }) => React.JSX.Element
  disabled?: boolean
}

export const getGitLabMRFilters = createLocalizedCatalog(
  (): { id: GitLabTaskFilter; label: string }[] => [
    { id: 'opened', label: translate('auto.components.TaskPage.606a85c774', 'Open') },
    { id: 'merged', label: translate('auto.components.TaskPage.37a82eaaf8', 'Merged') },
    { id: 'closed', label: translate('auto.components.TaskPage.d09bf34db7', 'Closed') },
    { id: 'all', label: translate('auto.components.TaskPage.c2268a9982', 'All') }
  ]
)

// Who the MR list is narrowed to, chosen alongside its state; null lists everyone's.
export const getGitLabMRInvolvementFilters = createLocalizedCatalog(
  (): { id: GitLabMRInvolvement | null; label: string }[] => [
    {
      id: null,
      label: translate('auto.components.TaskPage.gitlabInvolvementEveryone', 'Everyone')
    },
    { id: 'authored', label: translate('auto.components.TaskPage.7698af5263', 'Mine') },
    {
      id: 'reviewing',
      label: translate('auto.components.TaskPage.gitlabInvolvementReviewing', 'Reviewing')
    }
  ]
)

export const getGitLabIssueFilters = createLocalizedCatalog(
  (): { id: GitLabIssueFilter; label: string }[] => [
    { id: 'opened', label: translate('auto.components.TaskPage.606a85c774', 'Open') },
    {
      id: 'assigned-to-me',
      label: translate('auto.components.TaskPage.94f0339621', 'Assigned to me')
    }
  ]
)

export const getSourceOptions = createLocalizedCatalog((): SourceOption[] => [
  {
    id: 'gitlab',
    label: translate('auto.components.TaskPage.11a828abf8', 'GitLab'),
    Icon: ({ className }) => <Gitlab className={className} />
  }
])
