// Review round 2: a folder workspace whose only identity is the legacy `ssh:<target>` host
// spelling used to lose that ownership at the load boundary (normalizeFolderWorkspaces strips
// fetch-time executionHostId), loading as a local row. The load boundary must keep the
// ownership pinned to the never-routable unresolved-owner sentinel instead.
import { describe, expect, it } from 'vitest'
import { LOCAL_EXECUTION_HOST_ID, UNRESOLVED_OWNER_HOST_ID } from '../execution-host/execution-host'
import { normalizeFolderWorkspaces } from './folder-workspaces'
import { getFolderWorkspaceHostId } from './folder-workspace-host-id'
import { getFolderWorkspaceWorktreeHostId } from './folder-workspace-worktree'

describe('loading an SSH-only legacy folder workspace', () => {
  const rawRow = {
    id: 'ws-ssh-legacy',
    projectGroupId: 'group-1',
    projectId: 'project-1',
    name: 'Old server workspace',
    folderPath: '/srv/deploy/app',
    executionHostId: 'ssh:old-target',
    linkedTask: null,
    comment: ''
  }

  it('keeps the SSH-only ownership as the unroutable unresolved-owner sentinel', () => {
    const [row] = normalizeFolderWorkspaces([rawRow], [])
    expect(row).toBeDefined()
    expect(row.connectionId).toBeNull()
    expect(row.executionHostId).toBe(UNRESOLVED_OWNER_HOST_ID)
    expect(getFolderWorkspaceWorktreeHostId(row)).toBe(UNRESOLVED_OWNER_HOST_ID)
    expect(getFolderWorkspaceHostId(row, [])).toBe(UNRESOLVED_OWNER_HOST_ID)
    expect(getFolderWorkspaceHostId(row, [])).not.toBe(LOCAL_EXECUTION_HOST_ID)
  })

  it('keeps the persisted sentinel through a save → reload round-trip and stays idempotent', () => {
    // Review round 3: the first load rewrites the legacy `ssh:` spelling to the sentinel, and
    // that rewritten row is exactly what persistence saves and the next load parses again.
    // Re-normalization must recognize the sentinel itself, or the ownership degrades back to
    // a local directory on every restart after the first save.
    const [firstLoad] = normalizeFolderWorkspaces([rawRow], [])
    const savedRow: unknown = JSON.parse(JSON.stringify(firstLoad))
    const [secondLoad] = normalizeFolderWorkspaces([savedRow], [])
    expect(secondLoad.executionHostId).toBe(UNRESOLVED_OWNER_HOST_ID)
    expect(getFolderWorkspaceWorktreeHostId(secondLoad)).toBe(UNRESOLVED_OWNER_HOST_ID)
    expect(getFolderWorkspaceHostId(secondLoad, [])).not.toBe(LOCAL_EXECUTION_HOST_ID)
    // Further generations (save → reload again) stay pinned to the sentinel too.
    const [thirdLoad] = normalizeFolderWorkspaces([JSON.parse(JSON.stringify(secondLoad))], [])
    expect(thirdLoad.executionHostId).toBe(UNRESOLVED_OWNER_HOST_ID)
  })

  it('still strips fetch-time runtime host ids, which stay absent from the loaded row', () => {
    const [row] = normalizeFolderWorkspaces(
      [{ ...rawRow, id: 'ws-runtime', executionHostId: 'runtime:env-9' }],
      []
    )
    expect(row.executionHostId).toBeUndefined()
    expect(row.connectionId).toBeNull()
    expect(getFolderWorkspaceWorktreeHostId(row)).toBe(LOCAL_EXECUTION_HOST_ID)
  })

  it('leaves an ordinary local folder workspace exactly local', () => {
    const [row] = normalizeFolderWorkspaces(
      [{ ...rawRow, id: 'ws-local', executionHostId: undefined }],
      []
    )
    expect(row.executionHostId).toBeUndefined()
    expect(getFolderWorkspaceWorktreeHostId(row)).toBe(LOCAL_EXECUTION_HOST_ID)
    expect(getFolderWorkspaceHostId(row, [])).toBe(LOCAL_EXECUTION_HOST_ID)
  })
})
