import type { RuntimeStore } from '../../../runtime/construction/runtime-store-contract'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { readListedFolders, readWorkspaceParents } from './deleted-workspace-folders'
import type { ChatHistorySweepResult } from './gone-workspace-folder-groups'
import {
  sweepNativeChatsWithTelemetry,
  type OrcaChatDeletionObserver
} from './deleted-workspace-native-chats'
import type { ChatHistoryCleanupTelemetry } from '../../../telemetry/deleted-chats-telemetry'
import {
  buildCleanupTelemetry,
  emptyAgentTotals,
  emptyCleanupTelemetry
} from './chat-history-cleanup-telemetry-builder'

export type { ChatHistorySweepResult }
export type ChatHistorySweepParts = {
  transcripts: ChatHistorySweepResult
  orcaChats: ChatHistorySweepResult
  resumeAfter?: string
  notScanned?: true
  telemetry?: ChatHistoryCleanupTelemetry
}
export type ChatHistorySweepOptions = Pick<ChatHistorySweepDeps, 'resumeAfter' | 'budgetEndsAt'> & {
  orcaChatDeletion?: OrcaChatDeletionObserver
}

export type ChatHistorySweepDeps = {
  store: RuntimeStore
  now: number
  signal?: AbortSignal
  listNativeChats?: () => readonly AgentSessionRecord[]
  forgetNativeChats?: (
    chats: AgentSessionRecord[],
    shouldForget: (chat: AgentSessionRecord) => Promise<boolean>
  ) => Promise<ChatHistorySweepResult>
  isOrcaChatsEnabled?: () => boolean
  resumeAfter?: string
  budgetEndsAt?: number
  nativeBudgetEndsAt?: number
  botsRoot?: string | null
}

/** Deletes OneTox chats whose OneTox workspace folder is gone. */
export async function sweepDeletedWorkspaceChatHistory(
  deps: ChatHistorySweepDeps
): Promise<ChatHistorySweepParts> {
  const result: ChatHistorySweepResult = { deleted: 0, failed: 0, freedBytes: 0 }
  const listed = await readListedFolders(deps.store, deps.signal, deps.botsRoot)
  if (!listed.complete) {
    console.info('[workspace-cleanup] Chat history sweep skipped: listed folders incomplete')
    const telemetry = emptyCleanupTelemetry('skipped_catalog_incomplete')
    return deps.resumeAfter
      ? {
          transcripts: result,
          orcaChats: result,
          resumeAfter: deps.resumeAfter,
          notScanned: true,
          telemetry
        }
      : { transcripts: result, orcaChats: result, notScanned: true, telemetry }
  }
  const parents = await readWorkspaceParents(deps.store, listed, deps.signal, deps.botsRoot)
  if (parents.ids.size === 0) {
    if (deps.isOrcaChatsEnabled?.()) {
      console.info('[workspace-cleanup] Chat history sweep skipped: no workspace parent folders')
    }
    return {
      transcripts: result,
      orcaChats: result,
      notScanned: true,
      telemetry: emptyCleanupTelemetry('skipped_no_nested_parents')
    }
  }
  const nativePass = await sweepNativeChatsWithTelemetry({
    ...deps,
    listed,
    parentIds: parents.ids,
    botsRootPaths: parents.botsRootPaths
  })
  const telemetry = buildCleanupTelemetry({
    outcome: 'completed',
    nestedParents: parents.ids.size,
    outOfScope: nativePass.outOfScope,
    agents: {
      orcaChats: nativePass.totals,
      claude: emptyAgentTotals(),
      codex: emptyAgentTotals(),
      otherAgents: emptyAgentTotals()
    },
    groupKept: {
      stillExists: 0,
      notInParent: 0,
      listedClaim: 0,
      stillAllowedFalse: 0
    },
    nativeGroupKept: nativePass.groupKept,
    kept: { idleGrace: 0, resumedElsewhere: 0, unreadable: 0 },
    nativeKept: nativePass.nativeKept
  })
  return { transcripts: result, orcaChats: nativePass.result, telemetry }
}
