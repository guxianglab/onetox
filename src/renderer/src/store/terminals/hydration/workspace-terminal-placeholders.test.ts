// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { buildRuntimeSessionPlaceholders } from './workspace-terminal-placeholders'

const HOST = toRuntimeExecutionHostId('wsl:ubuntu')
const KEY = 'repo-p1::/home/dev/p1'

function hostRepo(id: string): Repo {
  return {
    id,
    path: `/home/dev/${id}`,
    displayName: id,
    badgeColor: '#000',
    addedAt: 5,
    connectionId: null,
    executionHostId: HOST
  }
}

describe('runtime session placeholders', () => {
  it('stands in for a project whose host list has not loaded yet', () => {
    const built = buildRuntimeSessionPlaceholders({
      repos: [],
      runtimeHostIdByWorkspaceSessionKey: { [KEY]: HOST },
      worktreesByRepo: {}
    })
    expect(built.repos).toMatchObject([{ id: 'repo-p1', addedAt: 0, executionHostId: HOST }])
  })

  it('keeps the workspace but makes no row for a project the known list lacks', () => {
    const built = buildRuntimeSessionPlaceholders({
      repos: [hostRepo('other')],
      runtimeHostIdByWorkspaceSessionKey: { [KEY]: HOST },
      worktreesByRepo: {},
      isRepoCatalogKnown: () => true
    })
    expect(built.repos.map((repo) => repo.id)).toEqual(['other'])
    expect(built.worktreesByRepo['repo-p1']).toMatchObject([{ id: KEY, hostId: HOST }])
  })
})

