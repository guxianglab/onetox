// Review round 2 repro: an SSH-only legacy folder workspace loaded as local, so the production
// path status function stat-ed its folder path on this machine and answered exists:true when a
// same-named local directory happened to exist. The load-boundary sentinel must keep the row
// off the local path probe entirely.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { normalizeFolderWorkspaces } from '../../shared/folder-workspaces/folder-workspaces'
import { getFolderWorkspacePathStatus } from './folder-workspace-path-status'

const sandboxRoots: string[] = []

afterEach(() => {
  for (const root of sandboxRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 })
  }
})

function loadedLegacyWorkspace(localTwinPath: string) {
  return normalizeFolderWorkspaces(
    [
      {
        id: 'ws-ssh-legacy',
        projectGroupId: 'group-1',
        projectId: 'project-1',
        name: 'Old server workspace',
        folderPath: localTwinPath,
        executionHostId: 'ssh:old-target',
        linkedTask: null,
        comment: ''
      }
    ],
    []
  )
}

describe('the folder workspace path status of a loaded SSH-only legacy workspace', () => {
  it('never probes the local disk, even when a same-named local directory exists', async () => {
    const root = mkdtempSync(join(tmpdir(), 'orca-legacy-ssh-path-'))
    sandboxRoots.push(root)
    // The legacy remote path coincides with a directory that exists on this machine.
    const localTwinPath = join(root, 'deployed-app')
    mkdirSync(localTwinPath, { recursive: true })

    const store = {
      getRepos: () => [],
      getProjectGroups: () => [],
      getFolderWorkspaces: () => loadedLegacyWorkspace(localTwinPath)
    }
    const status = await getFolderWorkspacePathStatus(store, {
      scope: 'folder-workspace',
      folderWorkspaceId: 'ws-ssh-legacy'
    })
    expect(status).toEqual({ path: localTwinPath, exists: false, reason: 'unavailable' })
  })

  it('keeps refusing the local probe after save → reload of the persisted sentinel row', async () => {
    // Review round 3: the sentinel rewrite happens on the FIRST load only, so the row the
    // store saves (and the next load parses) carries `runtime:unresolved-owner`, not the raw
    // `ssh:` spelling. The reload must keep the sentinel, or a same-named local directory
    // starts answering exists:true after the first restart.
    const root = mkdtempSync(join(tmpdir(), 'orca-legacy-ssh-path-'))
    sandboxRoots.push(root)
    const localTwinPath = join(root, 'deployed-app')
    mkdirSync(localTwinPath, { recursive: true })

    const [firstLoad] = loadedLegacyWorkspace(localTwinPath)
    expect(firstLoad.executionHostId).toBe('runtime:unresolved-owner')
    const savedRow: unknown = JSON.parse(JSON.stringify(firstLoad))

    const store = {
      getRepos: () => [],
      getProjectGroups: () => [],
      getFolderWorkspaces: () => normalizeFolderWorkspaces([savedRow], [])
    }
    const status = await getFolderWorkspacePathStatus(store, {
      scope: 'folder-workspace',
      folderWorkspaceId: 'ws-ssh-legacy'
    })
    expect(status).toEqual({ path: localTwinPath, exists: false, reason: 'unavailable' })
  })

  it('still probes the local disk for an ordinary local folder workspace', async () => {
    const root = mkdtempSync(join(tmpdir(), 'orca-legacy-ssh-path-'))
    sandboxRoots.push(root)
    const localPath = join(root, 'local-folder')
    mkdirSync(localPath, { recursive: true })

    const store = {
      getRepos: () => [],
      getProjectGroups: () => [],
      getFolderWorkspaces: () =>
        normalizeFolderWorkspaces(
          [
            {
              id: 'ws-local',
              projectGroupId: 'group-1',
              projectId: 'project-1',
              name: 'Local folder workspace',
              folderPath: localPath,
              linkedTask: null,
              comment: ''
            }
          ],
          []
        )
    }
    const status = await getFolderWorkspacePathStatus(store, {
      scope: 'folder-workspace',
      folderWorkspaceId: 'ws-local'
    })
    expect(status).toEqual({ path: localPath, exists: true })
  })
})
