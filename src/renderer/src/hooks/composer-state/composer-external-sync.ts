import type { ComposerTargetState } from './composer-target-state-contract'
import type { ComposerExternalSyncState } from './composer-external-sync-contract'
import { useHostRuntimeEffects } from './workspace-target/host-runtime-effects'
import { useLinkedItemLookupEffects } from './linked-work-items/linked-item-lookup-effects'

export function useComposerExternalSync(target: ComposerTargetState): ComposerExternalSyncState {
  useHostRuntimeEffects({
    commitHookCheckIfCurrent: target.providerRuntimeSync.commitHookCheckIfCurrent,
    connectionId: target.workspaceIdentityState.connectionId,
    disabledTuiAgents: target.workspaceIdentityState.disabledTuiAgents,
    ensureDetectedAgents: target.workspaceIdentityState.ensureDetectedAgents,
    ensureRemoteDetectedAgents: target.workspaceIdentityState.ensureRemoteDetectedAgents,
    ensureRuntimeDetectedAgents: target.workspaceIdentityState.ensureRuntimeDetectedAgents,
    fallbackDefaultAgent: target.workspaceIdentityState.fallbackDefaultAgent,
    isRemote: target.workspaceIdentityState.isRemote,
    loadHookCheckForRepo: target.providerRuntimeSync.loadHookCheckForRepo,
    newWorkspaceDraft: target.composerTargetStore.newWorkspaceDraft,
    repoId: target.initialTargetState.repoId,
    runtimeEnvironmentId: target.workspaceIdentityState.runtimeEnvironmentId,
    selectedRepoHookContextKey: target.runtimeTargetSelection.selectedRepoHookContextKey,
    setTuiAgent: target.workspaceIdentityState.setTuiAgent,
    settings: target.composerTargetStore.settings,
    tuiAgent: target.workspaceIdentityState.tuiAgent
  })
  const linkedItemLookupEffects = useLinkedItemLookupEffects({
    baseBranch: target.workspaceIdentityState.baseBranch,
    linkQuery: target.asyncComposerState.linkQuery,
    prefetchWorktreeCreateBase: target.composerTargetStore.prefetchWorktreeCreateBase,
    repoId: target.initialTargetState.repoId,
    selectedRepo: target.runtimeTargetSelection.selectedRepo,
    selectedRepoConnectionId: target.runtimeTargetSelection.selectedRepoConnectionId,
    selectedRepoIsGit: target.runtimeTargetSelection.selectedRepoIsGit,
    selectedRepoSshStatus: target.runtimeTargetSelection.selectedRepoSshStatus,
    setLinkDebouncedQuery: target.asyncComposerState.setLinkDebouncedQuery,
    setSetupDecision: target.asyncComposerState.setSetupDecision,
    setupConfig: target.derivedComposerState.setupConfig,
    setupPolicy: target.derivedComposerState.setupPolicy,
    shouldWaitForSetupCheck: target.derivedComposerState.shouldWaitForSetupCheck,
    sshConnectedGeneration: 0
  })
  return {
    linkedItemLookupEffects
  }
}
