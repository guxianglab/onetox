// Bounded, cancellable, non-promoting cold usage-limit wait hold for workspace cleanup.
// Runs ONLY for workspaces that have already passed all cheaper checks and would otherwise be removed.
import { access } from 'node:fs/promises'
import type { Repo } from '../../../shared/repository/repo-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import type { RuntimeStore } from '../../runtime/construction/runtime-store-contract'
import { isUsageLimitChatOpen } from '../../native-chat/agent-session-wire/recovery/structured-agent-session-usage-limit-disposition'
import { getStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { structuredAgentSessionHostRefusal } from '../../runtime/agent-session/installation/structured-agent-session-host-refusal'
import {
  journalDatabasePath,
  journalDomainDatabasePath
} from '../../native-chat/agent-session-journal/database/journal-host-database'
import { getProfileUserDataPath } from '../../orca-profiles/profile-storage-paths'
import {
  createOpenWorkspaceChatIndex,
  type OpenChatIndexStore
} from './workspace-cleanup-open-chat-index'

/** Caps cold SQLite journal reads per cleanup pass; remaining candidates stay held until the next pass. */
export const MAX_CLEANUP_COLD_USAGE_LIMIT_READS = 16

export type BotUsageLimitHoldOutcome = 'none' | 'waiting' | 'unverified'

export type BotUsageLimitHoldHost = {
  deps: {
    store: OpenChatIndexStore
  }
  usageLimitContinue?: {
    isSessionCachedOrLoaded?: (id: string) => boolean
    readCleanupUsageLimitWait: (
      id: string,
      options?: { signal?: AbortSignal }
    ) => Promise<'waiting' | 'none' | 'unavailable'>
  }
}

export type BotUsageLimitHoldChecker = {
  checkWorkspace: (args: {
    worktreeId: string
    path: string
    repo: Repo
  }) => Promise<BotUsageLimitHoldOutcome>
  coldReadsUsed: () => number
  dispose: () => void
}

async function isExistingFile(candidate: string): Promise<boolean> {
  try {
    await access(candidate)
    return true
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return false
    }
    throw error
  }
}

/** Returns false only when both chat DB paths are absent (ENOENT/ENOTDIR); real FS errors rethrow to fail closed. */
export async function checkPersistedChatDatabaseExists(stateDirectory: string): Promise<boolean> {
  const [domain, legacy] = await Promise.all([
    isExistingFile(journalDomainDatabasePath(stateDirectory)),
    isExistingFile(journalDatabasePath(stateDirectory))
  ])
  return domain || legacy
}

/**
 * Creates a per-run checker for active/scheduled usage-limit waits in a worktree's open chats.
 * Never installs or promotes the chat host, never promotes legacy journal conversions, and
 * bounds cold reads sequentially under `signal`.
 */
export function createBotUsageLimitHoldChecker(args: {
  store: RuntimeStore
  signal?: AbortSignal
  maxColdReads?: number
  getHost?: () => BotUsageLimitHoldHost | null
  getHostRefusal?: () => unknown
  hasPersistedChatDb?: () => Promise<boolean>
}): BotUsageLimitHoldChecker {
  const maxColdReads = args.maxColdReads ?? MAX_CLEANUP_COLD_USAGE_LIMIT_READS
  const getHost = args.getHost ?? (() => getStructuredAgentSessionHost())
  const getHostRefusal = args.getHostRefusal ?? structuredAgentSessionHostRefusal
  const hasPersistedChatDb =
    args.hasPersistedChatDb ?? (() => checkPersistedChatDatabaseExists(getProfileUserDataPath()))
  let coldReads = 0
  let persistedChatDbKnown: boolean | 'unreadable' | null = null
  const openChatIndex = createOpenWorkspaceChatIndex(args.signal)

  return {
    coldReadsUsed: () => coldReads,
    dispose: openChatIndex.dispose,
    checkWorkspace: async ({ worktreeId }) => {
      if (args.signal?.aborted) {
        return 'unverified'
      }
      const host = getHost()
      if (!host) {
        if (getHostRefusal() !== null) {
          return 'unverified'
        }
        if (persistedChatDbKnown === null) {
          try {
            persistedChatDbKnown = await hasPersistedChatDb()
          } catch {
            persistedChatDbKnown = 'unreadable'
          }
        }
        return persistedChatDbKnown === false ? 'none' : 'unverified'
      }
      const recordStore = host.deps.store
      const openSessionIds = new Set<string>()
      try {
        // 1. Check this host's workspace sessions for the worktree (catches unreadable records too).
        const listed = recordStore.listWorkspaceSessions({
          executionHostId: LOCAL_EXECUTION_HOST_ID,
          workspaceKind: 'git-worktree',
          workspaceId: worktreeId,
          wslDistro: null
        })
        if (listed.hasUnreadable) {
          return 'unverified'
        }
        for (const sessionId of listed.sessionIds) {
          if (isUsageLimitChatOpen(recordStore, sessionId)) {
            openSessionIds.add(sessionId)
          }
        }
        // 2. Include any open/background chat in this worktree via store's incremental key index.
        if (openChatIndex.collectOpenSessionIds(recordStore, worktreeId, openSessionIds) !== 'ok') {
          return 'unverified'
        }
      } catch {
        return 'unverified'
      }
      if (openSessionIds.size === 0) {
        return 'none'
      }
      const usageLimit = host.usageLimitContinue
      if (!usageLimit) {
        return 'unverified'
      }
      // Sequential, budgeted, signal-cancellable reads — never Promise.all over the fleet.
      for (const sessionId of openSessionIds) {
        if (args.signal?.aborted) {
          return 'unverified'
        }
        const loaded = usageLimit.isSessionCachedOrLoaded?.(sessionId) === true
        if (!loaded) {
          if (coldReads >= maxColdReads) {
            return 'unverified'
          }
          coldReads += 1
        }
        try {
          const outcome = await usageLimit.readCleanupUsageLimitWait(sessionId, {
            signal: args.signal
          })
          if (outcome === 'waiting') {
            return 'waiting'
          }
          if (outcome === 'unavailable') {
            return 'unverified'
          }
        } catch {
          return 'unverified'
        }
      }
      return 'none'
    }
  }
}
