// Review acceptance: a legacy SSH folder pin must never load a workspace as local.
import { describe, expect, it } from 'vitest'
import type { FolderWorkspace } from '../../folder-workspaces/folder-workspace-types'
import { toSshExecutionHostId, UNRESOLVED_OWNER_HOST_ID } from '../../execution-host/execution-host'
import {
  getFolderWorkspaceExecutionHostIdForRows,
  getProjectGroupExecutionHostIdForRows
} from './host-filtering'

const DEFAULT_HOST = 'local' as const
// A legacy `ssh:` spelling arrives as unvalidated persisted data, not a current host id.
// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the legacy `ssh:` spelling is deliberately un-admittable by FolderWorkspace's host union; the filtering must keep accepting it.
const legacySshFolderPin = toSshExecutionHostId('prod-box') as FolderWorkspace['executionHostId']

describe('legacy SSH folder and group row hosts', () => {
  it('maps a legacy ssh: folder pin to the unresolved-owner host', () => {
    expect(
      getFolderWorkspaceExecutionHostIdForRows({
        folderWorkspace: { connectionId: null, executionHostId: legacySshFolderPin },
        projectGroup: undefined,
        defaultHostId: DEFAULT_HOST
      })
    ).toBe(UNRESOLVED_OWNER_HOST_ID)
  })

  it('keeps mapping workspace and group connectionId pins to the unresolved-owner host', () => {
    expect(
      getFolderWorkspaceExecutionHostIdForRows({
        folderWorkspace: { connectionId: 'prod-box', executionHostId: null },
        projectGroup: undefined,
        defaultHostId: DEFAULT_HOST
      })
    ).toBe(UNRESOLVED_OWNER_HOST_ID)
    expect(
      getFolderWorkspaceExecutionHostIdForRows({
        folderWorkspace: { connectionId: null, executionHostId: null },
        projectGroup: { connectionId: 'prod-box', executionHostId: null },
        defaultHostId: DEFAULT_HOST
      })
    ).toBe(UNRESOLVED_OWNER_HOST_ID)
  })

  it('maps a legacy ssh: group stamp to the unresolved-owner host', () => {
    expect(
      getProjectGroupExecutionHostIdForRows(
        { connectionId: null, executionHostId: toSshExecutionHostId('prod-box') },
        DEFAULT_HOST
      )
    ).toBe(UNRESOLVED_OWNER_HOST_ID)
  })

  it('a group with no legacy ownership still answers the default host', () => {
    expect(
      getProjectGroupExecutionHostIdForRows(
        { connectionId: null, executionHostId: null },
        DEFAULT_HOST
      )
    ).toBe(DEFAULT_HOST)
    expect(
      getFolderWorkspaceExecutionHostIdForRows({
        folderWorkspace: { connectionId: null, executionHostId: null },
        projectGroup: { connectionId: null, executionHostId: null },
        defaultHostId: DEFAULT_HOST
      })
    ).toBe(DEFAULT_HOST)
  })
})
