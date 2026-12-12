import type { ComposerModel } from './composer-model'
export type ComposerSourceState = {
  sourceIdentityActions: Pick<
    ComposerModel,
    | 'applyLinkedGitLabWorkItem'
    | 'handleLinkPopoverChange'
    | 'handleRemoveLinkedWorkItem'
    | 'handleNameValueChange'
    | 'handleBranchNameOverrideChange'
  >
  attachmentDropState: Pick<
    ComposerModel,
    | 'addComposerAttachments'
    | 'insertComposerFolderPaths'
    | 'uploadComposerPaths'
    | 'handleAddAttachment'
    | 'applyLocalComposerDrop'
    | 'applyNativeDrop'
  >
  targetChangeActions: Pick<
    ComposerModel,
    'handleRepoChange' | 'handleFolderSourceRepoChange' | 'handleProjectHostSetupChange'
  >
  projectTargetActions: Pick<ComposerModel, 'handleProjectChange' | 'selectAddedProjectGroup'>
  branchStartPointActions: Pick<
    ComposerModel,
    | 'showProjectRequiredError'
    | 'handleSparseSelectPreset'
    | 'handleBaseBranchChange'
    | 'handleBaseBranchMrSelect'
    | 'selectAddedProjectRepo'
  >
  gitlabProviderSelection: Pick<ComposerModel, 'handleSmartGitLabItemSelect'>
  workItemSourceActions: Pick<
    ComposerModel,
    'handleSmartBranchSelect' | 'handleReuseSelectedBranchChange'
  >
  issueSourceActions: Pick<ComposerModel, 'handleClearSmartNameSelection' | 'smartNameSelection'>
  composerNavigationActions: Pick<
    ComposerModel,
    'handleOpenAgentSettings' | 'handleOpenJiraSettings' | 'folderCreateDisabled'
  >
}
