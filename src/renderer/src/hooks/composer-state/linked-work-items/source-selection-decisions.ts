import type { GitLabWorkItem } from '../../../../../shared/gitlab/gitlab-types'

export type SmartSourceSelection = { kind: 'gitlab-mr'; repoId: string; item: GitLabWorkItem }
