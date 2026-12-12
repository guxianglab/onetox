import type { GitLabWorkItem } from '../../../../shared/gitlab/gitlab-types'
import type { GitPushTarget } from '../../../../shared/worktree/types'
import type { SparsePreset } from '../../../../shared/worktree/create-types'
import type { SmartWorkspaceNameSelection } from '@/components/new-workspace/name-field/smart-workspace-name-field-model'
export type ComposerSourceModel = {
  addComposerAttachments: (paths: string[]) => void
  applyLinkedGitLabWorkItem: (item: GitLabWorkItem) => void
  applyNativeDrop: (paths: string[], isCurrentOwner: () => boolean) => Promise<void>
  applyLocalComposerDrop: (paths: string[], canApply?: () => boolean) => Promise<void>
  canPrefetchSelectedRepoWorkItems: boolean
  folderCreateDisabled: boolean
  handleAddAttachment: () => Promise<void>
  handleBaseBranchChange: (next: string | undefined) => void
  handleBaseBranchMrSelect: (
    nextBaseBranch: string,
    item: GitLabWorkItem,
    nextPushTarget?: GitPushTarget | undefined,
    nextCompareBaseRef?: string | undefined,
    options?: { sourceAlreadyLinked?: boolean }
  ) => void
  handleBranchNameOverrideChange: (value: string | undefined) => void
  handleClearSmartNameSelection: () => void
  handleFolderSourceRepoChange: (value: string) => void
  handleLinkPopoverChange: (open: boolean) => void
  handleNameValueChange: (nextName: string) => void
  handleOpenAgentSettings: () => void
  handleOpenJiraSettings: () => void
  handleProjectChange: (projectId: string) => void
  handleProjectHostSetupChange: (setupId: string) => void
  handleRemoveLinkedWorkItem: () => void
  handleRepoChange: (
    value: string,
    options?: { preserveStartFrom?: boolean | undefined; forceResetStartFrom?: boolean | undefined }
  ) => void
  handleReuseSelectedBranchChange: (next: boolean) => void
  handleSmartBranchSelect: (refName: string, localBranchName: string) => void
  handleSmartGitLabItemSelect: (item: GitLabWorkItem) => void
  handleSparseSelectPreset: (preset: SparsePreset | null) => void
  insertComposerFolderPaths: (folderPaths: string[]) => void
  onConnectSelectedProjectGroup: () => Promise<void>
  onConnectSelectedRepo: () => Promise<void>
  prefetchSshConnectedGeneration: number
  selectAddedProjectGroup: (groupId: string) => boolean
  selectAddedProjectRepo: (nextRepoId: string) => void
  showProjectRequiredError: () => void
  smartNameSelection: SmartWorkspaceNameSelection | null
  uploadComposerPaths: (
    sourcePaths: string[],
    targetEnvironmentId?: string | null,
    targetConnectionId?: string | null,
    targetRepoPath?: string | null,
    targetWorktreeId?: string | null,
    canReportFailure?: () => boolean
  ) => Promise<{ filePaths: string[]; folderPaths: string[] } | null>
}
