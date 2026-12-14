import type {
  ChatHistoryCleanupAgentTotals,
  ChatHistoryCleanupKeptReason,
  ChatHistoryCleanupTelemetry
} from '../../../telemetry/deleted-chats-telemetry'
import type { GoneFolderGroupKeptCounts } from './gone-workspace-folder-groups'

const KEPT_REASON_PRIORITY: readonly Exclude<ChatHistoryCleanupKeptReason, 'none'>[] = [
  'unsupported_agent',
  'idle_grace',
  'uncopied',
  'active_or_open',
  'still_allowed_false',
  'listed_claim',
  'not_in_parent',
  'still_exists'
]

export function emptyAgentTotals(): ChatHistoryCleanupAgentTotals {
  return { deleted: 0, bytes: 0, kept: 0, failed: 0 }
}

export function emptyCleanupTelemetry(
  outcome: ChatHistoryCleanupTelemetry['outcome']
): ChatHistoryCleanupTelemetry {
  return {
    outcome,
    nestedParents: 0,
    outOfScope: 0,
    agents: {
      orcaChats: emptyAgentTotals(),
      claude: emptyAgentTotals(),
      codex: emptyAgentTotals(),
      otherAgents: emptyAgentTotals()
    },
    topKeptReason: 'none'
  }
}

export function pickTopKeptReason(
  counts: Partial<Record<Exclude<ChatHistoryCleanupKeptReason, 'none'>, number>>
): ChatHistoryCleanupKeptReason {
  let top: ChatHistoryCleanupKeptReason = 'none'
  let topCount = 0
  for (const reason of KEPT_REASON_PRIORITY) {
    const count = counts[reason] ?? 0
    if (count > topCount) {
      top = reason
      topCount = count
    }
  }
  return top
}

export function buildCleanupTelemetry(input: {
  outcome: ChatHistoryCleanupTelemetry['outcome']
  nestedParents: number
  outOfScope: number
  agents: ChatHistoryCleanupTelemetry['agents']
  groupKept: GoneFolderGroupKeptCounts
  nativeGroupKept: GoneFolderGroupKeptCounts
  kept: { idleGrace: number; resumedElsewhere: number; unreadable: number }
  nativeKept: { idleGrace: number; activeOrOpen: number; uncopied: number }
}): ChatHistoryCleanupTelemetry {
  const { groupKept, nativeGroupKept, kept, nativeKept } = input
  return {
    outcome: input.outcome,
    nestedParents: input.nestedParents,
    outOfScope: input.outOfScope,
    agents: input.agents,
    topKeptReason: pickTopKeptReason({
      unsupported_agent: input.agents.otherAgents.kept,
      idle_grace: kept.idleGrace + nativeKept.idleGrace,
      uncopied: nativeKept.uncopied,
      active_or_open: nativeKept.activeOrOpen,
      unreadable: kept.unreadable,
      still_allowed_false: groupKept.stillAllowedFalse + nativeGroupKept.stillAllowedFalse,
      listed_claim: groupKept.listedClaim + nativeGroupKept.listedClaim,
      not_in_parent: groupKept.notInParent + nativeGroupKept.notInParent,
      still_exists: groupKept.stillExists + nativeGroupKept.stillExists
    })
  }
}
