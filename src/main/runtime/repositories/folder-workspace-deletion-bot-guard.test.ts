import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeAppEnvironment } from '../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import { deleteFolderWorkspaceRow } from './folder-workspace-deletion'
import { botHomeFolder } from '../../bots/bot-home'
import type { RuntimeProjectGroupDependencies } from './runtime-project-group-contract'
import type { RuntimeStore } from '../construction/runtime-store-contract'

function createDeps(args: {
  folderWorkspaceId: string
  botFolderWorkspaceId?: string
  botGroupFolderWorkspaceId?: string
  pendingHomeDraft?: { id: string; folder: string }
  folderPath?: string
}) {
  const removeFolderWorkspace = vi.fn(() => true)
  const rawStore = {
    getFolderWorkspaces: () => [
      {
        id: args.folderWorkspaceId,
        projectGroupId: 'group-1',
        name: 'Home',
        folderPath: args.folderPath ?? '/tmp/home'
      }
    ],
    getProjectGroups: () => [],
    getBotsIncludingPending: args.pendingHomeDraft
      ? () => [
          {
            id: args.pendingHomeDraft!.id,
            folder: args.pendingHomeDraft!.folder,
            folderWorkspaceId: args.pendingHomeDraft!.id
          }
        ]
      : undefined,
    getBots: () =>
      args.botFolderWorkspaceId
        ? [{ id: 'bot-1', folderWorkspaceId: args.botFolderWorkspaceId }]
        : [],
    getWorkspaceSessionHostIds: () => [],
    removeFolderWorkspace
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Minimal test double implementing only the RuntimeStore methods read by deleteFolderWorkspaceRow.
  const store = rawStore as unknown as RuntimeStore

  const deps: RuntimeProjectGroupDependencies = {
    getStore: () => store,
    resolveRepo: vi.fn(),
    notifyReposChanged: vi.fn(),
    resolveFolderConnectionId: () => null,
    teardownFolderWorkspacePtys: vi.fn(async () => undefined),
    acquireFileWatcherRemoval: vi.fn(async () => ({ finish: async () => undefined })),
    cleanupRemovedFolderWorkspaceState: vi.fn(),
    emitWorktreeLifecycle: vi.fn(),
    isBotGroupHome: (id) => id === args.botGroupFolderWorkspaceId
  }
  return { deps, removeFolderWorkspace }
}

describe('deleteFolderWorkspaceRow bot home guard', () => {
  beforeEach(() => {
    installFakeAppEnvironment()
  })

  it('refuses direct deletion of a bot home folder workspace', async () => {
    const { deps, removeFolderWorkspace } = createDeps({
      folderWorkspaceId: 'fw-bot',
      botFolderWorkspaceId: 'fw-bot'
    })
    await expect(deleteFolderWorkspaceRow(deps, 'fw-bot', {})).rejects.toThrow(
      'Cannot delete a bot home folder workspace directly. Delete the bot instead.'
    )
    expect(removeFolderWorkspace).not.toHaveBeenCalled()
  })

  it('refuses direct deletion of a bot group home folder workspace', async () => {
    const { deps, removeFolderWorkspace } = createDeps({
      folderWorkspaceId: 'fw-group',
      botGroupFolderWorkspaceId: 'fw-group'
    })
    await expect(deleteFolderWorkspaceRow(deps, 'fw-group', {})).rejects.toThrow(
      'Cannot delete a bot group home folder workspace directly. Delete the bot group instead.'
    )
    expect(removeFolderWorkspace).not.toHaveBeenCalled()
  })

  it('refuses direct deletion while only the offer pending draft claims the home by path', async () => {
    const pending = { id: 'bot-offer', folder: 'release-reader-bot-offer' }
    const { deps, removeFolderWorkspace } = createDeps({
      folderWorkspaceId: 'fw-offer-pending',
      pendingHomeDraft: pending,
      folderPath: botHomeFolder(pending)
    })
    await expect(deleteFolderWorkspaceRow(deps, 'fw-offer-pending', {})).rejects.toThrow(
      'Cannot delete a bot home folder workspace directly. Delete the bot instead.'
    )
    expect(removeFolderWorkspace).not.toHaveBeenCalled()
  })

  it('allows internal bot teardown with allowBotHome', async () => {
    const { deps, removeFolderWorkspace } = createDeps({
      folderWorkspaceId: 'fw-bot',
      botFolderWorkspaceId: 'fw-bot'
    })
    await expect(
      deleteFolderWorkspaceRow(deps, 'fw-bot', { allowBotHome: true, discardUnsavedDrafts: true })
    ).resolves.toEqual({ deleted: true })
    expect(removeFolderWorkspace).toHaveBeenCalledWith('fw-bot')
  })
})
