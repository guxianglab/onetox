// Export and subtraction must share repo/folder host attribution or migrated rows can remain behind.
import {
  parseExecutionHostId,
  parseSshExecutionHostTargetId
} from '../../../../../shared/execution-host/execution-host'
import {
  resolveFolderWorkspaceHost,
  type FolderWorkspaceHostState
} from '../../../../../shared/folder-workspaces/folder-workspace-execution-host'
import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../../shared/repository/repo-types'

function matchesOrcadTarget(
  candidate: string | null | undefined,
  targets: string | ReadonlySet<string>
): boolean {
  if (typeof targets === 'string') {
    return candidate === targets
  }
  return candidate !== null && candidate !== undefined && targets.has(candidate)
}

/**
 * The legacy `ssh:<target>` owner a pre-removal profile recorded for this repo: an explicit
 * `ssh:` executionHostId names its decoded target, and otherwise a present connectionId was the
 * dial target. getRepoExecutionHostId no longer yields those spellings (the host variant is
 * removed, fail-closed), so the source-scope matchers decode them in place.
 */
function getLegacySshRepoTargetId(repo: Repo): string | null {
  const explicit = repo.executionHostId?.trim()
  if (explicit) {
    const legacyTargetId = parseSshExecutionHostTargetId(explicit)
    if (legacyTargetId !== null) {
      return legacyTargetId
    }
    // A parsable `local`/`runtime:` explicit id never fell through to the connectionId mapping;
    // an unparsable one did, exactly like the removed reader.
    if (parseExecutionHostId(explicit) !== null) {
      return null
    }
  }
  return repo.connectionId?.trim() || null
}

function repoMatchesOrcadTargets(repo: Repo, targets: string | ReadonlySet<string>): boolean {
  if (matchesOrcadTarget(repo.connectionId, targets)) {
    return true
  }
  const legacyTargetId = getLegacySshRepoTargetId(repo)
  return legacyTargetId !== null && matchesOrcadTarget(legacyTargetId, targets)
}

export function repoBelongsToOrcadSource(repo: Repo, targetId: string): boolean {
  return repoMatchesOrcadTargets(repo, targetId)
}

export function repoBelongsToAnyOrcadSource(repo: Repo, targetIds: ReadonlySet<string>): boolean {
  return repoMatchesOrcadTargets(repo, targetIds)
}

export function projectGroupBelongsToOrcadSource(
  group: Pick<ProjectGroup, 'connectionId' | 'executionHostId'>,
  targetId: string
): boolean {
  if (group.connectionId === targetId) {
    return true
  }
  // Legacy persisted `ssh:<target>` pins keep attributing groups after the host variant's removal.
  return parseSshExecutionHostTargetId(group.executionHostId) === targetId
}

export function projectGroupBelongsToAnyOrcadSource(
  group: Pick<ProjectGroup, 'connectionId' | 'executionHostId'>,
  targetIds: ReadonlySet<string>
): boolean {
  if (matchesOrcadTarget(group.connectionId, targetIds)) {
    return true
  }
  // Legacy persisted `ssh:<target>` pins keep attributing groups after the host variant's removal.
  const legacyTargetId = parseSshExecutionHostTargetId(group.executionHostId)
  return legacyTargetId !== null && targetIds.has(legacyTargetId)
}

/** One row's possible source owners (the predicate `orcadSourceFolderWorkspaceIds` applies per target). */
export function orcadSourceTargetIdsForFolder(
  state: FolderWorkspaceHostState,
  workspace: FolderWorkspace,
  groupConnection: string | null | undefined
): (string | null)[] {
  const host = resolveFolderWorkspaceHost(state, workspace.id)
  return [
    workspace.connectionId ?? groupConnection ?? null,
    host.kind === 'ssh' ? host.targetId : null
  ]
}

/** Resolve inferred folder ownership before removing repos. */
export function orcadSourceFolderWorkspaceIds(
  state: FolderWorkspaceHostState,
  targetId: string
): Set<string> {
  const groupConnectionById = new Map(
    state.projectGroups.map((group) => [group.id, group.connectionId])
  )
  const owned = (workspace: FolderWorkspace): boolean => {
    if (
      (workspace.connectionId ?? groupConnectionById.get(workspace.projectGroupId) ?? null) ===
      targetId
    ) {
      return true
    }
    const host = resolveFolderWorkspaceHost(state, workspace.id)
    return host.kind === 'ssh' && host.targetId === targetId
  }
  return new Set(state.folderWorkspaces.filter(owned).map((workspace) => workspace.id))
}
