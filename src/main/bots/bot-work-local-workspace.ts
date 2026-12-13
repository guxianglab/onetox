// Local workspace probes for BotWorkRuntime.
import { access } from 'node:fs/promises'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../shared/execution-host/execution-host'
import type { WorktreeMeta } from '../../shared/worktree/meta-types'
import { parseWslUncPath } from '../../shared/file-access/wsl-paths'
import type { ScopedWorktreeReads } from '../runtime/workspaces/catalog/scoped-worktree-row-resolution'
import type { ExternalConversationLinkStore } from '../external-conversations/external-conversation-links'
import type { BotWorkWorkspace } from './bot-work-types'
import type { BotWorkWorkspaceShow } from './bot-work-workspace-show'

export type BotWorkRepo = ReturnType<ExternalConversationLinkStore['getRepos']>[number]

type BotWorkPrMeta = Partial<Pick<WorktreeMeta, 'linkedPR' | 'suppressedGitHubPR' | 'hostId'>>

type LinkStoreWorktreeMeta = NonNullable<
  ReturnType<ExternalConversationLinkStore['getWorktreeMeta']>
>

export type BotWorkLinkStore = Omit<
  ExternalConversationLinkStore,
  'getWorktreeMeta' | 'getWorktreeMetaForHost' | 'getAllWorktreeMeta' | 'getAllWorktreeMetaForHost'
> & {
  getRepos: () => readonly BotWorkRepo[]
  peekWorktreeMetaForHost?: (
    worktreeId: string,
    executionHostId: ExecutionHostId
  ) => BotWorkPrMeta | undefined
  getWorktreeMetaForHost?: (
    worktreeId: string,
    executionHostId: ExecutionHostId
  ) => (LinkStoreWorktreeMeta & BotWorkPrMeta) | undefined
  getWorktreeMeta: (worktreeId: string) => (LinkStoreWorktreeMeta & BotWorkPrMeta) | undefined
  getAllWorktreeMeta: () => Record<string, LinkStoreWorktreeMeta & BotWorkPrMeta>
  getAllWorktreeMetaForHost?: (
    hostId: ExecutionHostId,
    repoId?: string
  ) => Record<string, LinkStoreWorktreeMeta & BotWorkPrMeta>
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath)
    return true
  } catch {
    return false
  }
}

/** `check`'s answer under `key`, asked once per batch (in-flight calls coalesce). */
function existsOnce(
  key: string,
  check: () => Promise<boolean>,
  known: Map<string, Promise<boolean>>
): Promise<boolean> {
  let pending = known.get(key)
  if (!pending) {
    pending = check()
    known.set(key, pending)
  }
  return pending
}

/** Only this machine's own disk proves a deletion, with the repository still there: an SSH host,
 *  a stopped WSL distro or an unmounted drive proves nothing. */
export async function isLocalWorkspaceGone(
  repo: BotWorkRepo,
  parsed: { worktreePath: string },
  exists: Map<string, Promise<boolean>>
): Promise<boolean> {
  if (
    getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID ||
    parseWslUncPath(parsed.worktreePath)
  ) {
    return false
  }
  if (
    await existsOnce(
      `worktree:${parsed.worktreePath}`,
      () => pathExists(parsed.worktreePath),
      exists
    )
  ) {
    return false
  }
  // Probe the repo path fresh on a missing worktree so a volume lost mid-batch never closes rows.
  return pathExists(repo.path)
}

/** One of this host's surviving worktrees as the work record reads it. */
export async function readLocalWorkspaceMeta(
  showManagedTerminalWorkspace: BotWorkWorkspaceShow,
  worktreeId: string,
  reads: ScopedWorktreeReads
): Promise<BotWorkWorkspace> {
  const worktree = await showManagedTerminalWorkspace(`id:${worktreeId}`, undefined, reads)
  return {
    name: worktree.displayName || worktree.branch,
    branch: worktree.branch || null,
    head: worktree.head,
    pullRequest: null
  }
}
