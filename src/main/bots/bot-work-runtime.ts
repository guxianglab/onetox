// The work record as this runtime reads it: links from the conversation store, workers from
// orchestration, workspaces from the runtime's worktrees.
import type { AgentJournalMessageItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { splitWorktreeId } from '../../shared/worktree/id'
import { findLink, findLinkForSession } from '../external-conversations/external-conversation-links'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import {
  BotWorkRecord,
  type BotTurnAddress,
  type BotWorkWorker,
  type BotWorkWorkspace
} from './bot-work-record'
import type { BotWorkHost } from './bot-work-store'
import { botWorkStoreFile, type BotWorkRemote } from './bot-work-ops'
import type { BotsDbWorkerClient } from './db-worker/bots-db-worker-client'
import type { BotWorkWorkspaceShow } from './bot-work-workspace-show'
import type { ScopedWorktreeReads } from '../runtime/workspaces/catalog/scoped-worktree-row-resolution'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { readWorkers } from './bot-work-workers-read'
import { readRemoteWorkspace } from './bot-work-remote-workspace'
import { getRemoteDispatch } from '../runtime/orchestration/db/remote-owned/remote-dispatch-records'
import {
  isLocalWorkspaceGone,
  readLocalWorkspaceMeta,
  type BotWorkLinkStore,
  type BotWorkRepo
} from './bot-work-local-workspace'

type TurnMessage = Pick<AgentJournalMessageItem, 'origin'>

export type BotWorkRuntime = Pick<
  OrcaRuntimeService,
  | 'getOrchestrationDb'
  | 'resolveOrchestrationWorkerServer'
  | 'callOrchestrationWorkerServer'
  | 'getOrchestrationFleetAgentStatusSnapshot'
  | 'ensureStructuredAgentSessionHost'
  | 'getAgentStatusSnapshotFn'
> & {
  showManagedTerminalWorkspace: BotWorkWorkspaceShow
  linkStore: () => BotWorkLinkStore | null
}

/** 'local', or the paired server a Dispatch runs on: federated, or the server's own. */
export function botWorkHostOf(db: OrchestrationDb, dispatchId: string): BotWorkHost {
  return (
    db.getFederatedDispatch(dispatchId)?.environment_id ??
    getRemoteDispatch(db, dispatchId)?.environment_id ??
    'local'
  )
}

/** One batch's workspace reader; `reads`: its repo reads, `exists`: its path checks, both shared
 *  across every workspace in the batch so duplicate paths and worktrees are probed at most once. */
export function workspaceReader(
  runtime: BotWorkRuntime,
  reads: ScopedWorktreeReads = new Map(),
  exists = new Map<string, Promise<boolean>>()
): (worker: BotWorkWorker) => Promise<BotWorkWorkspace | 'gone' | null> {
  const localCache = new Map<string, Promise<BotWorkWorkspace>>()
  const goneCache = new Map<string, Promise<boolean>>()
  const remoteCache = new Map<string, Promise<BotWorkWorkspace | null>>()
  let cachedRepos: readonly BotWorkRepo[] | null = null
  const reposById = new Map<string, BotWorkRepo>()

  const findRepo = (repos: readonly BotWorkRepo[], repoId: string): BotWorkRepo | undefined => {
    if (repos !== cachedRepos) {
      cachedRepos = repos
      reposById.clear()
      for (const entry of repos) {
        if (!reposById.has(entry.id)) {
          reposById.set(entry.id, entry)
        }
      }
    }
    return reposById.get(repoId)
  }

  const checkGone = (
    worktreeId: string,
    repo: BotWorkRepo,
    parsed: { worktreePath: string }
  ): Promise<boolean> => {
    let pending = goneCache.get(worktreeId)
    if (!pending) {
      pending = isLocalWorkspaceGone(repo, parsed, exists)
      goneCache.set(worktreeId, pending)
    }
    return pending
  }

  return async (worker) => {
    if (worker.host !== 'local') {
      return readRemoteWorkspace(runtime, worker, remoteCache)
    }
    if (!worker.worktreeId) {
      return null
    }
    const existingFull = localCache.get(worker.worktreeId)
    if (existingFull) {
      return existingFull
    }
    const store = runtime.linkStore()
    const parsed = splitWorktreeId(worker.worktreeId)
    if (!store || !parsed) {
      return null
    }
    const repo = findRepo(store.getRepos(), parsed.repoId)
    if (!repo) {
      return null
    }
    if (await checkGone(worker.worktreeId, repo, parsed)) {
      return 'gone'
    }
    let read = localCache.get(worker.worktreeId)
    if (!read) {
      read = readLocalWorkspaceMeta(runtime.showManagedTerminalWorkspace, worker.worktreeId, reads)
      localCache.set(worker.worktreeId, read)
    }
    return read
  }
}

/** The bot conversation a session's turn came from. A bot's Chat is its owner's too, so there only
 *  a connector's message names one; its link then names the conversation that wrote last. A thread's
 *  chat keeps its thread for an owner's message typed in OneTox, which is marked asked in the app. */
async function readTurnAddress(
  runtime: BotWorkRuntime,
  sessionId: string,
  message: TurnMessage
): Promise<BotTurnAddress | null> {
  const store = runtime.linkStore()
  if (!store) {
    return null
  }
  const link = findLinkForSession(store, sessionId)?.link
  if (!link?.bot) {
    return null
  }
  if (link.bot.kind === 'bot-chat' && message.origin !== 'connector') {
    return null
  }
  return {
    botId: link.bot.botId,
    address: { source: link.source, externalId: link.externalId },
    ...(message.origin === 'connector' ? {} : { askedInApp: true })
  }
}

/** `db`: the runtime's bots DB worker, which runs the store's SQL. */
export function runtimeBotWork(
  runtime: BotWorkRuntime,
  db: Pick<BotsDbWorkerClient, 'work'>
): BotWorkRecord {
  const stores = new Map<string, BotWorkRemote>()
  return new BotWorkRecord({
    // Per profile: a profile switch reads that profile's record.
    store: () => {
      const path = botWorkStoreFile(getProfileUserDataPath())
      const store = stores.get(path) ?? db.work(path)
      stores.set(path, store)
      return store
    },
    workers: (dispatchIds) => readWorkers(runtime, dispatchIds),
    workspaces: () => workspaceReader(runtime),
    turnAddress: (sessionId, message) => readTurnAddress(runtime, sessionId, message),
    conversationTitle: (address) => {
      if (address.source === 'chat') {
        const chat = getStructuredAgentSessionHost()?.deps.store.getConversation(address.externalId)
        return chat?.conversationName || null
      }
      const store = runtime.linkStore()
      return (store && findLink(store, address)?.link.title) || null
    }
  })
}
