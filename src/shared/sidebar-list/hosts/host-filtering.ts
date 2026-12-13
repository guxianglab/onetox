import {
  ALL_EXECUTION_HOSTS_SCOPE,
  getConnectionExecutionHostId,
  getWorktreeExecutionHostId,
  normalizeExecutionHostId,
  parseSshExecutionHostTargetId,
  UNRESOLVED_OWNER_HOST_ID,
  type ExecutionHostId,
  type ExecutionHostScope
} from '../../execution-host/execution-host'
import type { FolderWorkspace } from '../../folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../project/groups/project-group-types'
import type { Repo } from '../../repository/repo-types'
import type { HostSectionOption } from './host-section-rows'

/** null means "no host filter" — every host is visible. */
export function getVisibleSidebarHostIds(
  visibleWorkspaceHostIds: readonly ExecutionHostId[] | null | undefined,
  workspaceHostScope: ExecutionHostScope
): readonly ExecutionHostId[] | null {
  return (
    visibleWorkspaceHostIds ??
    (workspaceHostScope === ALL_EXECUTION_HOSTS_SCOPE ? null : [workspaceHostScope])
  )
}

export function getVisibleSidebarHostIdSet(
  visibleWorkspaceHostIds: readonly ExecutionHostId[] | null | undefined,
  workspaceHostScope: ExecutionHostScope
): Set<ExecutionHostId> | null {
  const visibleHostIds = getVisibleSidebarHostIds(visibleWorkspaceHostIds, workspaceHostScope)
  return visibleHostIds ? new Set<ExecutionHostId>(visibleHostIds) : null
}

/** False when addHostSectionRows cannot split rows by host: one host in view, or only one known. */
export function mayDrawHostSections(args: {
  hostOptions: readonly HostSectionOption[]
  workspaceHostScope: ExecutionHostScope
  visibleWorkspaceHostIds?: readonly ExecutionHostId[] | null
}): boolean {
  const visibleHostIds = getVisibleSidebarHostIds(
    args.visibleWorkspaceHostIds,
    args.workspaceHostScope
  )
  return (!visibleHostIds || visibleHostIds.length > 1) && args.hostOptions.length > 1
}

// Use identical host filtering for visible cards and Cmd+1–9 numbering.
export function filterProjectGroupsForVisibleHosts(
  projectGroups: readonly ProjectGroup[],
  visibleHostIdSet: ReadonlySet<ExecutionHostId> | null,
  defaultHostId: ExecutionHostId
): readonly ProjectGroup[] {
  if (!visibleHostIdSet) {
    return projectGroups
  }
  return projectGroups.filter((group) =>
    visibleHostIdSet.has(getProjectGroupExecutionHostIdForRows(group, defaultHostId))
  )
}

export function filterReposForVisibleHosts(
  repos: readonly Repo[],
  visibleHostIdSet: ReadonlySet<ExecutionHostId> | null,
  defaultHostId: ExecutionHostId
): readonly Repo[] {
  return visibleHostIdSet
    ? repos.filter((repo) =>
        visibleHostIdSet.has(getWorktreeExecutionHostId({}, repo, defaultHostId))
      )
    : repos
}

export function filterFolderWorkspacesForVisibleHosts(
  folderWorkspaces: readonly FolderWorkspace[],
  projectGroups: readonly ProjectGroup[],
  visibleHostIdSet: ReadonlySet<ExecutionHostId> | null,
  defaultHostId: ExecutionHostId
): readonly FolderWorkspace[] {
  if (!visibleHostIdSet) {
    return folderWorkspaces
  }
  const projectGroupById = new Map(projectGroups.map((group) => [group.id, group]))
  return folderWorkspaces.filter((folderWorkspace) =>
    visibleHostIdSet.has(
      getFolderWorkspaceExecutionHostIdForRows({
        folderWorkspace,
        projectGroup: projectGroupById.get(folderWorkspace.projectGroupId),
        defaultHostId
      })
    )
  )
}

export function getProjectGroupExecutionHostIdForRows(
  group: Pick<ProjectGroup, 'connectionId' | 'executionHostId'>,
  defaultHostId: ExecutionHostId
): ExecutionHostId {
  const executionHostId = normalizeExecutionHostId(group.executionHostId)
  if (executionHostId) {
    return executionHostId
  }
  // A legacy `ssh:` spelling or `connectionId` named an SSH target this build no longer serves
  // (fail-closed), so it maps to the never-matched unresolved-owner host instead of the default.
  if (parseSshExecutionHostTargetId(group.executionHostId) || group.connectionId) {
    return UNRESOLVED_OWNER_HOST_ID
  }
  return defaultHostId
}

export function getFolderWorkspaceExecutionHostIdForRows({
  folderWorkspace,
  projectGroup,
  defaultHostId
}: {
  folderWorkspace: Pick<FolderWorkspace, 'connectionId' | 'executionHostId'>
  projectGroup: Pick<ProjectGroup, 'connectionId' | 'executionHostId'> | undefined
  defaultHostId: ExecutionHostId
}): ExecutionHostId {
  const explicitFolderHostId = normalizeExecutionHostId(folderWorkspace.executionHostId)
  if (explicitFolderHostId) {
    return explicitFolderHostId
  }
  // A legacy `ssh:` folder pin is unreachable ownership in this build: it never loads as local.
  if (parseSshExecutionHostTargetId(folderWorkspace.executionHostId)) {
    return UNRESOLVED_OWNER_HOST_ID
  }
  if (projectGroup) {
    const explicitProjectGroupHostId = normalizeExecutionHostId(projectGroup.executionHostId)
    if (explicitProjectGroupHostId) {
      return explicitProjectGroupHostId
    }
    const projectGroupHostId = getProjectGroupExecutionHostIdForRows(projectGroup, defaultHostId)
    if (projectGroupHostId !== defaultHostId || !folderWorkspace.connectionId) {
      return projectGroupHostId
    }
  }
  return folderWorkspace.connectionId
    ? // A legacy `connectionId` names an unserved SSH target; the sentinel never matches a host.
      getConnectionExecutionHostId(folderWorkspace.connectionId)
    : defaultHostId
}
