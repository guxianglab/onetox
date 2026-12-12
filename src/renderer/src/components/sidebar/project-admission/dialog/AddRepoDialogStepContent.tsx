import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { CloneStep } from './AddRepoCloneStep'
import { CreateStep } from './AddRepoCreateStep'
import { AddRepoLocalStartStep } from './AddRepoStartSteps'
import { AddRepoServerPathStartStep } from './AddRepoServerStartStep'
import { AddRepoNestedImportStep } from '../nested-import/AddRepoNestedImportStep'
import type { AddRepoDialogStep } from './add-repo-dialog-types'
import type { NestedRepoScanResult } from '../../../../../../shared/project/groups/project-group-types'
import type { GitAvailability } from '../create/create-project-defaults'
import type { CloneFolderOverride } from '../clone-folder/use-clone-folder-override'

type AddRepoDialogStepContentProps = {
  step: AddRepoDialogStep
  isRuntimeEnvironmentActive: boolean
  activeRuntimeEnvironmentId: string | null | undefined
  repoCount: number
  isAdding: boolean
  addProjectBusyLabel: string | null
  nestedScanInProgress: boolean
  nestedScanId: string | null
  serverPath: string
  directEntry?: boolean
  isAddingServerPath: boolean
  cloneUrl: string
  cloneDestination: string
  cloneError: string | null
  cloneFolder: CloneFolderOverride | null
  cloneProgress: { phase: string; percent: number } | null
  isCloning: boolean
  selectedHostLabel?: string | null
  nestedScan: NestedRepoScanResult | null
  nestedIsSsh?: boolean
  nestedSelectedPaths: Set<string>
  nestedGroupName: string
  createName: string
  createParent: string
  createError: string | null
  isCreating: boolean
  hostSelector?: ReactNode
  /** A WSL host's Windows drive refusal, with its "Add on this computer" action. */
  windowsDriveNotice?: ReactNode
  actionsDisabled?: boolean
  manualCreateParentEntry?: boolean
  browseHostKind?: 'local' | 'runtime'
  createDefaultParent: string
  createGitAvailability: GitAvailability
  createRuntimeParentStatus: 'idle' | 'checking' | 'failed'
  createParentDefaultPending: boolean
  onBrowse: () => void
  onOpenCloneStep: () => void
  onOpenCreateStep: () => void
  onStopNestedScan: () => void
  onServerPathChange: (path: string) => void
  onAddServerPath: (kind: 'git' | 'folder') => void
  onCloneUrlChange: (url: string) => void
  onCloneDestinationChange: (destination: string) => void
  onCloneFolderNameChange: (name: string) => void
  onPickCloneDestination: () => void
  onClone: () => void
  onNestedGroupNameChange: (name: string) => void
  onNestedSelectedPathsChange: Dispatch<SetStateAction<Set<string>>>
  onImportNestedRepos: (mode: 'project' | 'group' | 'separate') => void
  onOpenNestedRootFolder: () => void
  onCreateNameChange: (name: string) => void
  onCreateParentChange: (parent: string) => void
  onPickCreateParent: () => void
  onCreate: () => void
}

export function AddRepoDialogStepContent({
  step,
  isRuntimeEnvironmentActive,
  activeRuntimeEnvironmentId,
  repoCount,
  isAdding,
  addProjectBusyLabel,
  nestedScanInProgress,
  nestedScanId,
  serverPath,
  directEntry = false,
  isAddingServerPath,
  cloneUrl,
  cloneDestination,
  cloneError,
  cloneFolder,
  cloneProgress,
  isCloning,
  selectedHostLabel,
  nestedScan,
  nestedIsSsh,
  nestedSelectedPaths,
  nestedGroupName,
  createName,
  createParent,
  createError,
  isCreating,
  hostSelector,
  windowsDriveNotice,
  actionsDisabled = false,
  manualCreateParentEntry = isRuntimeEnvironmentActive,
  browseHostKind = 'local',
  createDefaultParent,
  createGitAvailability,
  createRuntimeParentStatus,
  createParentDefaultPending,
  onBrowse,
  onOpenCloneStep,
  onOpenCreateStep,
  onStopNestedScan,
  onServerPathChange,
  onAddServerPath,
  onCloneUrlChange,
  onCloneDestinationChange,
  onCloneFolderNameChange,
  onPickCloneDestination,
  onClone,
  onNestedGroupNameChange,
  onNestedSelectedPathsChange,
  onImportNestedRepos,
  onOpenNestedRootFolder,
  onCreateNameChange,
  onCreateParentChange,
  onPickCreateParent,
  onCreate
}: AddRepoDialogStepContentProps): React.JSX.Element | null {
  if (step === 'add') {
    return (
      <AddRepoLocalStartStep
        notice={windowsDriveNotice}
        repoCount={repoCount}
        isAdding={isAdding}
        addProjectBusyLabel={addProjectBusyLabel}
        nestedScanInProgress={nestedScanInProgress}
        nestedScanId={nestedScanId}
        hostSelector={hostSelector}
        actionsDisabled={actionsDisabled}
        browseHostKind={browseHostKind}
        onBrowse={onBrowse}
        onOpenCloneStep={onOpenCloneStep}
        onOpenCreateStep={onOpenCreateStep}
        onStopNestedScan={onStopNestedScan}
      />
    )
  }

  if (step === 'server-path') {
    return (
      <AddRepoServerPathStartStep
        notice={windowsDriveNotice}
        serverPath={serverPath}
        runtimeEnvironmentId={activeRuntimeEnvironmentId}
        isAddingServerPath={isAddingServerPath}
        addProjectBusyLabel={addProjectBusyLabel}
        hostSelector={hostSelector}
        directEntry={directEntry}
        onServerPathChange={onServerPathChange}
        onAddServerPath={onAddServerPath}
        onOpenCloneStep={onOpenCloneStep}
        onOpenCreateStep={onOpenCreateStep}
      />
    )
  }

  if (step === 'clone') {
    return (
      <CloneStep
        cloneUrl={cloneUrl}
        cloneDestination={cloneDestination}
        cloneError={cloneError}
        cloneFolder={cloneFolder}
        cloneProgress={cloneProgress}
        isCloning={isCloning}
        disableDestinationPicker={isRuntimeEnvironmentActive}
        runtimeEnvironmentId={activeRuntimeEnvironmentId}
        cloneTargetLabel={isRuntimeEnvironmentActive ? selectedHostLabel : null}
        onUrlChange={onCloneUrlChange}
        onDestChange={onCloneDestinationChange}
        onFolderNameChange={onCloneFolderNameChange}
        onPickDestination={onPickCloneDestination}
        onClone={onClone}
        submitDisabled={actionsDisabled}
      />
    )
  }

  if (step === 'nested' && nestedScan) {
    return (
      <AddRepoNestedImportStep
        scan={nestedScan}
        groupName={nestedGroupName}
        selectedPaths={nestedSelectedPaths}
        isAdding={isAdding}
        scanInProgress={nestedScanInProgress}
        isSsh={nestedIsSsh}
        onGroupNameChange={onNestedGroupNameChange}
        onSelectedPathsChange={onNestedSelectedPathsChange}
        onImport={onImportNestedRepos}
        onOpenAsFolder={onOpenNestedRootFolder}
        onStopScan={onStopNestedScan}
      />
    )
  }

  if (step === 'create') {
    return (
      <CreateStep
        createName={createName}
        createParent={createParent}
        createError={createError}
        isCreating={isCreating}
        defaultParent={createDefaultParent}
        gitAvailability={createGitAvailability}
        runtimeParentStatus={createRuntimeParentStatus}
        parentDefaultPending={createParentDefaultPending}
        manualParentEntry={manualCreateParentEntry}
        runtimeEnvironmentId={activeRuntimeEnvironmentId}
        onNameChange={onCreateNameChange}
        onParentChange={onCreateParentChange}
        onPickParent={onPickCreateParent}
        onCreate={onCreate}
        submitDisabled={actionsDisabled}
        notice={windowsDriveNotice}
      />
    )
  }

  return null
}
