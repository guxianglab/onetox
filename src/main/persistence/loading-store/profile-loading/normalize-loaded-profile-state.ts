import { decodeSavedLocalPtyReference } from '../../restoring-sessions/saved-local-terminal-ids'
import { normalizePersistedMobileClientTabSelections } from '../../../runtime/client/navigation/client-session-tab-selection-persistence'
import { normalizeFeatureInteractionTelemetryBuckets } from '../../../../shared/feature-education/interactions/feature-interactions'
import { normalizeFolderWorkspaceDiffComments } from '../../../workspaces/catalog/folder-workspace-diff-comments'
import { normalizeFolderWorkspaces } from '../../../../shared/folder-workspaces/folder-workspaces'
import { normalizeOrcadMigrationEvictedReceipts } from '../../../../shared/orcad-migration/orcad-migration-evicted-receipts'
import { normalizeOrcadMigrationImportReceipts } from '../../../../shared/orcad-migration/orcad-migration-manifest-validation'
import { normalizeOrcadMigrationStagedCatalogs } from '../../../../shared/orcad-migration/orcad-migration-staged-catalog-validation'
import { normalizeWorkspaceLineageByChildKey } from '../../applying-settings/ui-interaction-merge'
import { dropInferredParentsOverFolderParents } from '../workspace-lineage/folder-parent-lineage-persistence'
import { normalizeCrossStoreLineageByChildKey } from '../../../../shared/worktree/lineage/cross-store-lineage-records'
import { normalizePersistedBots } from '../../../../shared/bot-types'
import type { ProjectGroup } from '../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { splitBotsByOlderBuildSupport } from '../../../../shared/bots/bot-older-build-support'
import {
  moveRecordSharesToStore,
  sharesLiveInStore,
  withoutRecordShareFields
} from '../../../../shared/bots/bot-share-store'
import {
  markImmutableBotSnapshot,
  orderBotsBySavedOrder
} from '../../../../shared/bots/bot-lookup-index'
import { withBotAutomationAgents } from '../../../bots/bot-automation-agent-sync'
import { migrateExistingReposAgentWorkspaceTrust } from '../../tracking-repos/agent-workspace-trust-existing-repos-migration'
import {
  normalizeLegacyPaneKeyAliasEntries,
  normalizeMigrationUnsupportedPtyEntries
} from '../../restoring-sessions/pane-alias-normalization'
import type { PersistedState } from '../../../../shared/orca-profiles/persisted-state-types'
import type { PreparedLoadedTerminalSettings } from './prepare-loaded-terminal-settings'
import type { PreparedLoadedProfileSettings } from './prepare-loaded-profile-settings'
import { normalizeLoadedGlobalSettings } from './normalize-loaded-global-settings'
import { normalizeLoadedUiState } from './normalize-loaded-ui-state'
import {
  normalizeLoadedAutomationRuns,
  normalizeLoadedHostSessions,
  normalizeLoadedLocalSession,
  normalizeLoadedProjectCatalog
} from './normalize-loaded-state-collections'
import { normalizeRetiredNameRegistryMap } from '../project-catalog/retired-name-registry-normalization'
import { hydrateWorktreeMetaAliasProjection } from '../worktree-metadata/worktree-meta-alias-projection'

/**
 * Legacy `ssh:` execution hosts have no served target in this build; dialing them is refused
 * fail-closed downstream, so the stale spellings must not survive a profile load either. Strip
 * them from the archived fields once and mark the profile for save.
 *
 * Scope guard: a folder workspace's `connectionId` is the durable pin main projects from, and
 * runtime (recipe VM) workspaces still pin their provisioned target that way — only workspaces
 * whose effective host was a legacy `ssh:` spelling lose the pin. Repo `connectionId` and group
 * `connectionId` only ever named a legacy SSH dial target (runtime repos/groups carry a
 * `runtime:` executionHostId instead), so they clear unconditionally.
 */
function stripLegacySshProfileState(
  repos: Repo[],
  projectGroups: ProjectGroup[],
  folderWorkspaces: FolderWorkspace[],
  markNeedsSave: () => void
): void {
  let stripped = false
  for (const repo of repos) {
    if (repo.connectionId !== undefined && repo.connectionId !== null) {
      delete repo.connectionId
      stripped = true
    }
    if (typeof repo.executionHostId === 'string' && repo.executionHostId.startsWith('ssh:')) {
      delete repo.executionHostId
      stripped = true
    }
  }
  // Record which groups were legacy SSH before clearing, so workspace pins inherited from them
  // are judged against the loaded values, not the already-stripped ones.
  const legacySshGroupIds = new Set<string>()
  for (const group of projectGroups) {
    if (typeof group.executionHostId === 'string' && group.executionHostId.startsWith('ssh:')) {
      legacySshGroupIds.add(group.id)
      delete group.executionHostId
      stripped = true
    }
    if (group.connectionId !== undefined && group.connectionId !== null) {
      delete group.connectionId
      stripped = true
    }
  }
  for (const workspace of folderWorkspaces) {
    const ownHostId =
      typeof workspace.executionHostId === 'string' ? workspace.executionHostId : null
    if (ownHostId !== null && ownHostId.startsWith('ssh:')) {
      delete workspace.executionHostId
      if (workspace.connectionId !== undefined && workspace.connectionId !== null) {
        delete workspace.connectionId
      }
      stripped = true
    } else if (
      ownHostId === null &&
      legacySshGroupIds.has(workspace.projectGroupId) &&
      workspace.connectionId !== undefined &&
      workspace.connectionId !== null
    ) {
      delete workspace.connectionId
      stripped = true
    }
  }
  if (stripped) {
    markNeedsSave()
  }
}

export function normalizeLoadedProfileState(
  parsed: PersistedState,
  terminal: PreparedLoadedTerminalSettings,
  profile: PreparedLoadedProfileSettings,
  markNeedsSave: () => void
): PersistedState {
  const { defaults, migratedExternalVisibility, osc52ClipboardNoticePending } = terminal
  const { normalizedOnboarding, normalizedProjectGroups, loadedCompactWorktreeCards } = profile
  const projectCatalog = normalizeLoadedProjectCatalog(parsed, markNeedsSave)
  // Normalize local first; host partitions drop global fields already owned here.
  const workspaceSession = normalizeLoadedLocalSession(parsed, defaults, markNeedsSave)
  const normalizedFolderWorkspaces = normalizeFolderWorkspaces(
    parsed.folderWorkspaces,
    normalizedProjectGroups
  )
  // Legacy `ssh:` execution hosts are refused fail-closed in this build; drop the stale
  // spellings from the archived fields so a save rewrites the profile without them.
  stripLegacySshProfileState(
    migratedExternalVisibility.repos,
    normalizedProjectGroups,
    normalizedFolderWorkspaces,
    markNeedsSave
  )
  const parsedBotOrder = Array.isArray(parsed.botOrder)
    ? parsed.botOrder.filter((id): id is string => typeof id === 'string')
    : undefined
  const savedBots = [
    ...(Array.isArray(parsed.bots) ? parsed.bots : []),
    ...(Array.isArray(parsed.botsNewerAgents) ? parsed.botsNewerAgents : [])
  ]
  const normalizedBots =
    parsed.bots === undefined && parsed.botsNewerAgents === undefined
      ? undefined
      : normalizePersistedBots(savedBots)
  // Shares an earlier preview kept on records move to the share store; the move is saved with the
  // records in one write, so a failed save leaves them on the records to move again.
  const sharesMove = moveRecordSharesToStore(savedBots, parsed.botShares)
  if (sharesMove.moved) {
    markNeedsSave()
  }
  const botShares = sharesMove.store
  const allBots = (
    normalizedBots && parsedBotOrder
      ? orderBotsBySavedOrder(normalizedBots, parsedBotOrder)
      : normalizedBots
  )?.map((bot) => (sharesLiveInStore(botShares, bot.id) ? withoutRecordShareFields(bot) : bot))
  const { readable: bots, newer: botsNewerAgents } = allBots
    ? splitBotsByOlderBuildSupport(allBots)
    : { readable: undefined, newer: [] }
  if (bots) {
    markImmutableBotSnapshot(bots)
  }
  const hasStaleNewerBotState =
    botsNewerAgents.length === 0 &&
    (parsed.botsNewerAgents !== undefined || parsed.botOrder !== undefined)
  if (
    hasStaleNewerBotState ||
    (botsNewerAgents.length > 0 && parsed.bots?.length !== bots?.length)
  ) {
    markNeedsSave()
  }
  if (allBots !== undefined && parsed.botsPermissionDefaultMigrated !== true) {
    // Old bots were created with Ask; later explicit Ask overrides must survive reloads.
    for (const bot of allBots) {
      if (bot.permissionMode === 'ask') {
        delete bot.permissionMode
      }
    }
    markNeedsSave()
  }
  const workspaceLineageByChildKey = normalizeWorkspaceLineageByChildKey(
    parsed.workspaceLineageByChildKey
  )
  const worktreeLineageById = { ...parsed.worktreeLineageById }
  dropInferredParentsOverFolderParents(worktreeLineageById, workspaceLineageByChildKey)

  const legacyPaneKeyAliasEntries = normalizeLegacyPaneKeyAliasEntries(
    parsed.legacyPaneKeyAliasEntries
  ).map((entry) => {
    const decoded = decodeSavedLocalPtyReference(entry)
    if (decoded !== entry) {
      markNeedsSave()
    }
    return decoded
  })
  const migrationUnsupportedPtyEntries = normalizeMigrationUnsupportedPtyEntries(
    parsed.migrationUnsupportedPtyEntries
  ).map((entry) => {
    const decoded = entry.source === 'local' ? decodeSavedLocalPtyReference(entry) : entry
    if (decoded !== entry) {
      markNeedsSave()
    }
    return decoded
  })

  const {
    botsNewerAgents: _parsedBotsNewerAgents,
    botOrder: _parsedBotOrder,
    botShares: _parsedBotShares,
    ...restParsed
  } = parsed

  const state: PersistedState = {
    ...defaults,
    ...restParsed,
    featureInteractionTelemetryBuckets: normalizeFeatureInteractionTelemetryBuckets(
      parsed.featureInteractionTelemetryBuckets
    ),
    projectGroups: normalizedProjectGroups,
    repos: migrateExistingReposAgentWorkspaceTrust(
      migratedExternalVisibility.repos,
      parsed.settings,
      markNeedsSave
    ),
    projects: projectCatalog.projects,
    projectHostSetups: projectCatalog.projectHostSetups,
    folderWorkspaces: normalizedFolderWorkspaces,
    folderWorkspaceDiffComments: normalizeFolderWorkspaceDiffComments(
      parsed.folderWorkspaceDiffComments
    ),
    // Rehydrate canonical aliases/shared references omitted by serialization; absence stays absent.
    ...(parsed.worktreeMetaByIdentity === undefined
      ? {}
      : { worktreeMetaByIdentity: hydrateWorktreeMetaAliasProjection(parsed) }),
    worktreeLineageById,
    mobileClientTabSelectionsByDeviceId: normalizePersistedMobileClientTabSelections(
      parsed.mobileClientTabSelectionsByDeviceId
    ),
    workspaceLineageByChildKey,
    crossStoreLineageByChildKey: normalizeCrossStoreLineageByChildKey(
      parsed.crossStoreLineageByChildKey
    ),
    settings: normalizeLoadedGlobalSettings(parsed, terminal, profile),
    ui: normalizeLoadedUiState(
      parsed,
      defaults,
      normalizedOnboarding,
      loadedCompactWorktreeCards,
      osc52ClipboardNoticePending,
      markNeedsSave
    ),
    workspaceSession,
    // Keep local in workspaceSession for downgrade compatibility; validate other hosts independently.
    workspaceSessionsByHostId: normalizeLoadedHostSessions(
      parsed,
      defaults,
      workspaceSession,
      markNeedsSave
    ),
    // Legacy SSH targets have no served host in this build (fail-closed); a load clears them.
    sshTargets: [],
    deletedSshConfigAliases: Array.isArray(parsed.deletedSshConfigAliases)
      ? parsed.deletedSshConfigAliases.filter((alias): alias is string => typeof alias === 'string')
      : [],
    retiredWorktreeNamesByRepo: normalizeRetiredNameRegistryMap(parsed.retiredWorktreeNamesByRepo),
    retiredWorktreeNamesByNamespace: normalizeRetiredNameRegistryMap(
      parsed.retiredWorktreeNamesByNamespace
    ),
    sshRemotePtyLeases: parsed.sshRemotePtyLeases ?? [],
    sshPtyConsumerRecoveries: parsed.sshPtyConsumerRecoveries,
    migrationUnsupportedPtyEntries,
    legacyPaneKeyAliasEntries,
    // Bots that switched agents before their automations followed: those catch up once.
    automations: withBotAutomationAgents(
      Array.isArray(parsed.automations) ? parsed.automations : [],
      allBots ?? [],
      markNeedsSave
    ),
    automationRuns: normalizeLoadedAutomationRuns(parsed, markNeedsSave),
    ...(botShares !== undefined ? { botShares } : {}),
    ...(bots === undefined
      ? {}
      : {
          bots,
          botsPermissionDefaultMigrated: true as const,
          ...(botsNewerAgents.length > 0
            ? {
                botsNewerAgents: markImmutableBotSnapshot(botsNewerAgents),
                botOrder: markImmutableBotSnapshot(
                  parsedBotOrder ?? (allBots ?? []).map((bot) => bot.id)
                )
              }
            : {})
        }),
    orcadMigrationImportReceipts: normalizeOrcadMigrationImportReceipts(
      parsed.orcadMigrationImportReceipts
    ),
    orcadMigrationEvictedReceipts: normalizeOrcadMigrationEvictedReceipts(
      parsed.orcadMigrationEvictedReceipts
    ),
    orcadMigrationStagedCatalogs: normalizeOrcadMigrationStagedCatalogs(
      parsed.orcadMigrationStagedCatalogs
    ),
    onboarding: normalizedOnboarding
  }
  return state
}
