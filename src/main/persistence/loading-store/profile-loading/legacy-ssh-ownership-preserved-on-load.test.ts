// Review acceptance: a profile load keeps legacy SSH ownership instead of clearing it, so an old
// remote repo or workspace cannot become a local one on this machine.
import { homedir } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import { getFolderWorkspaceExecutionHostIdForRows } from '../../../../shared/sidebar-list/hosts/host-filtering'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  toSshExecutionHostId,
  UNRESOLVED_OWNER_HOST_ID
} from '../../../../shared/execution-host/execution-host'
import { getDefaultPersistedState } from '../../../../shared/orca-profiles/constants'
import { normalizeLoadedProfileState } from './normalize-loaded-profile-state'
import { prepareLoadedProfileSettings } from './prepare-loaded-profile-settings'
import { prepareLoadedTerminalSettings } from './prepare-loaded-terminal-settings'

const LEGACY_SSH_HOST = toSshExecutionHostId('prod-box')

function loadProfileWithLegacySshOwnership(): ReturnType<typeof normalizeLoadedProfileState> {
  const defaults = getDefaultPersistedState(homedir())
  // The load boundary sees unvalidated JSON, so the legacy spellings arrive as plain parsed data.
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fixture feeds the loader deliberately unvalidated legacy JSON whose removed `ssh:` spellings the default-state type no longer admits.
  const parsed = JSON.parse(
    JSON.stringify({
      ...defaults,
      repos: [
        {
          id: 'repo-legacy',
          path: '/srv/code/acme',
          displayName: 'acme',
          badgeColor: '#000000',
          addedAt: 1,
          kind: 'folder',
          connectionId: 'prod-box',
          executionHostId: LEGACY_SSH_HOST
        }
      ],
      projectGroups: [
        {
          id: 'group-legacy',
          name: 'Legacy',
          parentPath: null,
          parentGroupId: null,
          createdFrom: 'manual',
          tabOrder: 0,
          isCollapsed: false,
          color: null,
          createdAt: 1,
          updatedAt: 1,
          connectionId: 'prod-box',
          executionHostId: LEGACY_SSH_HOST
        }
      ],
      folderWorkspaces: [
        {
          id: '11111111-2222-4333-8444-555555555555',
          projectGroupId: 'group-legacy',
          projectId: 'project-legacy',
          name: 'Fix login',
          folderPath: '/srv/code/acme/fix-login',
          linkedTask: null,
          linkedTaskSourceContext: null,
          comment: '',
          isArchived: false,
          isUnread: false,
          isPinned: false,
          sortOrder: 0,
          lastActivityAt: 1,
          createdAt: 1,
          updatedAt: 1,
          connectionId: 'prod-box',
          executionHostId: LEGACY_SSH_HOST
        }
      ]
    })
  ) as typeof defaults
  const markNeedsSave = vi.fn()
  const terminal = prepareLoadedTerminalSettings(parsed, markNeedsSave)
  const profile = prepareLoadedProfileSettings(parsed, terminal.defaults, markNeedsSave)
  return normalizeLoadedProfileState(parsed, terminal, profile, markNeedsSave)
}

describe('loading a profile with legacy SSH ownership', () => {
  it('keeps the repo and workspace ownership instead of clearing it', () => {
    const loaded = loadProfileWithLegacySshOwnership()

    const repo = loaded.repos.find((entry) => entry.id === 'repo-legacy')
    expect(repo?.connectionId).toBe('prod-box')
    expect(repo?.executionHostId).toBe(LEGACY_SSH_HOST)

    // Since review round 2 the folder workspace row persists the unroutable unresolved-owner
    // sentinel (rewritten from the legacy `ssh:` spelling at the load boundary) alongside its
    // durable connectionId pin; both survive the load.
    const workspace = loaded.folderWorkspaces[0]
    expect(workspace?.connectionId).toBe('prod-box')
    expect(workspace?.executionHostId).toBe(UNRESOLVED_OWNER_HOST_ID)
  })

  it('still routes the kept ownership to the unresolved-owner host, never local', () => {
    const loaded = loadProfileWithLegacySshOwnership()

    const repo = loaded.repos.find((entry) => entry.id === 'repo-legacy')
    expect(getRepoExecutionHostId(repo ?? {})).toBe(UNRESOLVED_OWNER_HOST_ID)

    const workspace = loaded.folderWorkspaces[0]
    const group = loaded.projectGroups.find((entry) => entry.id === 'group-legacy')
    expect(
      getFolderWorkspaceExecutionHostIdForRows({
        folderWorkspace: workspace ?? { connectionId: null, executionHostId: null },
        projectGroup: group,
        defaultHostId: LOCAL_EXECUTION_HOST_ID
      })
    ).toBe(UNRESOLVED_OWNER_HOST_ID)
  })
})
