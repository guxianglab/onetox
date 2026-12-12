import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { QuickSubmitOptions } from './quick-creation-request'
import type { GitPushTarget } from '../../../../../shared/worktree/types'
import type { SetupDecision } from '../../../../../shared/worktree/create-types'
import type { WorkspaceIntentName } from '../../../../../shared/workspace/naming/workspace-name'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'
import type { WorktreeCreationRequest } from '@/lib/workspace/creation/pending-worktree-creation'
import type { ComposerCreateHandoff } from '@/lib/workspace/creation/composer-create-handoff'

export type QuickSubmitSource = {
  submitLinkedWorkItem: LinkedWorkItemSummary | null
  agent: TuiAgent | null
  submitTitleName: WorkspaceIntentName | null
  nameIsAutoManaged: boolean
  workspaceName: string
  nameWasGenerated: boolean
  smartSubmitBaseBranch: string | undefined
  submitCompareBaseRef: string | undefined
  submitPushTarget: GitPushTarget | undefined
  submitBranchNameOverride: string | undefined
}

export type PreparedQuickSubmit = QuickSubmitSource & {
  branchIntent?: WorktreeCreationRequest['branchIntent']
  effectiveSetupDecision: SetupDecision
  hookPreparation: WorktreeCreationRequest['hookPreparation']
  effectiveBranchNameOverride: string | undefined
  submitBaseBranch: string | undefined
  createDisplayName: string | undefined
  pendingFirstAgentMessageRename: boolean
  trimmedNote: string
}

export type ComposerSubmitModel = {
  executeQuickCreation: (
    requestedAgent: TuiAgent | null,
    workspaceNameSeed: string,
    workspaceRunContext: WorktreeCreationRequest['workspaceRunContext'],
    repoId: string,
    options?: QuickSubmitOptions,
    handoff?: ComposerCreateHandoff,
    memberBaseBranches?: Record<string, string>
  ) => Promise<void>
  prepareQuickSubmit: (
    requestedAgent: TuiAgent | null,
    workspaceNameSeed: string
  ) => Promise<PreparedQuickSubmit | null>
  prepareQuickSubmitSource: (
    requestedAgent: TuiAgent | null,
    workspaceNameSeed: string
  ) => QuickSubmitSource | null
  resetForNextCreate: () => void
  submitQuick: (agent: TuiAgent | null, options?: QuickSubmitOptions) => Promise<void>
  submitFolderTarget: (
    requestedAgent: TuiAgent | null,
    options?: QuickSubmitOptions
  ) => Promise<void>
}
