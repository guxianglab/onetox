import type { ComposerModel } from '../composer-model'

type LinkedItemLookupEffectsInput = Pick<
  ComposerModel,
  | 'baseBranch'
  | 'linkQuery'
  | 'prefetchWorktreeCreateBase'
  | 'repoId'
  | 'selectedRepo'
  | 'selectedRepoConnectionId'
  | 'selectedRepoIsGit'
  | 'selectedRepoSshStatus'
  | 'setLinkDebouncedQuery'
  | 'setSetupDecision'
  | 'setupConfig'
  | 'setupPolicy'
  | 'shouldWaitForSetupCheck'
>

import { canUseRepoBackedComposerSources } from '@/lib/workspace/creation/new-workspace-ssh-gate'
import { useEffect } from 'react'
import { getDefaultSetupDecision } from '../../../../../shared/workspace-setup/hooks/orca-hook-setup-config'

export function useLinkedItemLookupEffects(input: LinkedItemLookupEffectsInput) {
  const {
    baseBranch,
    linkQuery,
    prefetchWorktreeCreateBase,
    repoId,
    selectedRepoConnectionId,
    selectedRepoIsGit,
    selectedRepoSshStatus,
    setLinkDebouncedQuery,
    setSetupDecision,
    setupConfig,
    setupPolicy,
    shouldWaitForSetupCheck
  } = input

  const canPrefetchSelectedRepoWorkItems = canUseRepoBackedComposerSources({
    connectionId: selectedRepoConnectionId,
    status: selectedRepoSshStatus
  })

  // Direct SSH hosts are gone; no reconnect can gate prefetching, so this stays neutral.
  const prefetchSshConnectedGeneration = 0

  useEffect(() => {
    if (!repoId || !selectedRepoIsGit || !canPrefetchSelectedRepoWorkItems) {
      return
    }
    void prefetchWorktreeCreateBase(repoId, baseBranch)
  }, [
    baseBranch,
    canPrefetchSelectedRepoWorkItems,
    prefetchWorktreeCreateBase,
    repoId,
    selectedRepoIsGit
  ])

  useEffect(() => {
    setSetupDecision(
      shouldWaitForSetupCheck ? null : getDefaultSetupDecision(Boolean(setupConfig), setupPolicy)
    )
  }, [setupConfig, setupPolicy, shouldWaitForSetupCheck, setSetupDecision])

  useEffect(() => {
    const timeout = window.setTimeout(() => setLinkDebouncedQuery(linkQuery), 250)
    return () => window.clearTimeout(timeout)
  }, [linkQuery, setLinkDebouncedQuery])

  return {
    canPrefetchSelectedRepoWorkItems,
    prefetchSshConnectedGeneration
  }
}
