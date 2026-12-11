import type { WorkspaceSessionPartitionId } from '../../../../shared/workspace-session/teammate-homes-session-partition'
import type { PtyBindingFastLaneMiss } from './pty-binding-fast-lane'
import {
  terminalPanePlacementAgreement,
  type TerminalPanePlacementAgreement
} from '../../terminal-topology/pane-admission/terminal-pane-placement-agreement'
import {
  findTerminalBindingConflict,
  type TerminalOwnerConflictReason
} from '../../../../shared/workspace-layout/terminal-topology/terminal-owner-invariants'
import type { TerminalPanePlacement } from '../../../../shared/workspace-layout/terminal-topology/terminal-pane-placement'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session/workspace-session-state-types'

export type PtyBindingPath = 'durable_match' | 'durability_only' | 'mutation'

export type PtyBindingSpanOutcome = 'fast_lane' | 'flushed' | 'refused' | 'threw'

/** Tracing-only origin separates reattach hit rates from fresh spawns, which always flush. */
export type PtyBindingOrigin = 'reattach' | 'spawn' | 'relay_reattach' | 'split' | 'unknown'

export type PtySpawnCommitOrigin = Extract<PtyBindingOrigin, 'reattach' | 'spawn' | 'split'>

export function spawnCommitBindingOrigin(
  commit: { isReattach?: boolean; agentSessionEnsure?: { disposition: string } },
  expectedSourceBinding?: unknown
): PtySpawnCommitOrigin {
  if (expectedSourceBinding !== undefined) {
    return 'split'
  }
  return commit.isReattach === true || commit.agentSessionEnsure?.disposition === 'adopted'
    ? 'reattach'
    : 'spawn'
}

export type PtyBindingSpan = {
  setEligibility(verdict: { eligible: boolean; misses: readonly PtyBindingFastLaneMiss[] }): void
  setPath(path: PtyBindingPath): void
  setPlacement(agreement: TerminalPanePlacementAgreement): void
  /** Report-only: invariant failures do not block binding writes. */
  setOwnerConflict(reason: TerminalOwnerConflictReason | 'check_threw'): void
  finish(outcome: PtyBindingSpanOutcome, error?: unknown): void
}

/** The tracer sink is gone with observability; binding writes report into nothing. */
export function startPtyBindingSpan(_entry: {
  hostKind: 'local' | 'ssh' | 'runtime'
  origin: PtyBindingOrigin
  savePending: boolean
  generationGap: number
}): PtyBindingSpan {
  return {
    setEligibility() {},
    setPath() {},
    setPlacement() {},
    setOwnerConflict() {},
    finish() {}
  }
}

/** Reporting must not turn malformed state into a binding failure. */
export function reportPtyBindingPlacement(
  span: PtyBindingSpan,
  args: { placement?: TerminalPanePlacement; tabId: string; leafId: string },
  session: WorkspaceSessionState,
  worktreeId: string
): void {
  try {
    span.setPlacement(
      terminalPanePlacementAgreement(args.placement, session, worktreeId, args.tabId, args.leafId)
    )
  } catch {
    span.setPlacement('check_threw')
  }
}

/** Record invariant failures without refusing the binding. */
export function reportPtyBindingOwnerConflict(
  span: PtyBindingSpan,
  binding: Parameters<typeof findTerminalBindingConflict>[0],
  hostId: WorkspaceSessionPartitionId,
  partitions: Parameters<typeof findTerminalBindingConflict>[2]
): void {
  try {
    const conflict = findTerminalBindingConflict(binding, hostId, partitions)
    if (conflict) {
      span.setOwnerConflict(conflict.reason)
    }
  } catch {
    span.setOwnerConflict('check_threw')
  }
}
