import type { AgentStatus } from '../../../../shared/agent-status/title/agent-title-core'
import type { RuntimeTerminalAgentStatusEvent } from './terminal-agent-status-events'
import type { RuntimePtyWorktreeRecord } from '../records/runtime-terminal-state-records'
import { OrcaRuntimeWithGetUnpersistedTrackedTitleForPty } from './terminal-title-tracker'
import { detectAgentStatusFromTitle } from '../../../../shared/agent-status/title/agent-title-status'
import { jcodePaneTitleStatus } from '../../../../shared/agent-status/title/providers/jcode-terminal-title'

/** Retained slice of the trim-deleted title observation mixin: title → status
 *  classification, program activity and tracker lifecycle. The claude-evidence
 *  plumbing went with the claude trim; the rest still serves the runtime chain. */
export abstract class OrcaRuntimeWithApplyTrackedPtyTitle extends OrcaRuntimeWithGetUnpersistedTrackedTitleForPty {
  protected abstract collectPaneKeysForPty(ptyId: string): Set<string>
  protected abstract nextTitleObservationSequence(): number
  protected abstract setPtyManagementTitleFromObservedTitle(
    pty: RuntimePtyWorktreeRecord,
    title: string | null | undefined,
    observedAt: number
  ): void
  protected abstract resolvePtyTuiIdleWaiters(pty: RuntimePtyWorktreeRecord, ptyId: string): void
  protected abstract shouldDelayPtyBackedMobileSnapshotForForegroundAgent(
    pty: RuntimePtyWorktreeRecord,
    title: string
  ): boolean
  protected abstract getPendingForegroundAgentRefreshForTitle(
    ptyId: string,
    titleObservedAt: number
  ): Promise<boolean> | undefined
  protected abstract delayPtyBackedMobileSnapshotForForegroundAgent(
    ptyId: string,
    titleObservedAt: number,
    foregroundRefresh: Promise<boolean>
  ): void
  protected abstract deliverPendingMessagesForPty(ptyId: string): void
  protected abstract clearAgentPromptCorrelationForPty(ptyId: string): void
  /** `ref` is the terminal whose title changed or the pane key whose start facts did. */
  protected abstract markPaneLiveTitlesDirty(ref: string): void
  /** A title moved a terminal agent to another status; worktree.ps rows show it without a hook row. */
  protected abstract onTitleAgentStatusChanged(): void
  protected abstract recordAgentPromptLifecycleState(
    ptyId: string,
    status: AgentStatus | null
  ): void

  /** The panes a PTY's in-band status belongs to: its mounted leaves, else its own pane record. */
  protected resolveTerminalAgentStatusTargets(
    ptyId: string
  ): Pick<
    RuntimeTerminalAgentStatusEvent,
    'source' | 'paneKey' | 'tabId' | 'worktreeId' | 'connectionId' | 'terminalHandle'
  >[] {
    type TerminalAgentStatusTarget = Pick<
      RuntimeTerminalAgentStatusEvent,
      'source' | 'paneKey' | 'tabId' | 'worktreeId' | 'connectionId' | 'terminalHandle'
    >
    const targets = new Map<string, TerminalAgentStatusTarget>()
    const pty = this.ptysById.get(ptyId)
    const connectionId = pty?.connectionId ?? null
    for (const leaf of this.getLeavesForPty(ptyId)) {
      const paneKey = this.makeRuntimePaneKey(leaf)
      targets.set(paneKey, {
        source: 'mounted-leaf',
        paneKey,
        tabId: leaf.tabId,
        worktreeId: leaf.worktreeId,
        connectionId
      })
    }
    const recorded = targets.size === 0 && pty ? this.paneOfPty(pty) : null
    if (pty && recorded?.paneKey) {
      targets.set(recorded.paneKey, {
        source: 'pty-record',
        paneKey: recorded.paneKey,
        tabId: recorded.tabId ?? undefined,
        worktreeId: pty.worktreeId,
        connectionId
      })
    }
    if (this.onTerminalAgentStatus) {
      for (const target of targets.values()) {
        const terminalHandle = this.getAgentStatusTerminalHandleForPaneKey(target.paneKey)
        if (terminalHandle) {
          target.terminalHandle = terminalHandle
        }
      }
    }
    return [...targets.values()]
  }

  /** The command-code completion feature went with the trim; trackers carry no output detector. */
  protected createTerminalSideEffectCommandCodeDetector(): null {
    return null
  }

  protected override onPtyStopSettled(ptyId: string, stopped: boolean): void {
    this.openCodeRunLifetime.onStopSettled(ptyId, stopped)
  }

  /** The PTY's agent status under this title: the program's own OSC 7501 activity while it
   *  reports one, else what the title glyph says. */
  protected classifyPtyTitleStatus(ptyId: string, rawTitle: string): AgentStatus | null {
    const agent = this.getPaneTerminalAgent(ptyId)
    return (
      this.ptyTitleTrackersByPtyId.get(ptyId)?.programActivity ??
      jcodePaneTitleStatus(rawTitle, agent) ??
      detectAgentStatusFromTitle(rawTitle)
    )
  }

  /** Re-classifies the PTY under new program activity; on null the title's own glyph decides again. */
  protected applyPtyProgramActivity(ptyId: string, activity: AgentStatus | null): void {
    const entry = this.ptyTitleTrackersByPtyId.get(ptyId)
    if (!entry) {
      return
    }
    entry.programActivity = activity
    const pty = this.ptysById.get(ptyId)
    if (activity === null && pty?.lastExplicitAgentStatus?.programAtRest) {
      // The at-rest claim was the program's; a later agent in this pane must earn its own.
      const { programAtRest: _ended, ...status } = pty.lastExplicitAgentStatus
      pty.lastExplicitAgentStatus = status
    }
    // A stale-spinner clear stands for the title it replaced, so a dead spinner is not revived.
    // Programs that never set a title still report their status here.
    const title = entry.lastTitle ?? { raw: '', normalized: '' }
    const raw = pty?.titleDisplayClear?.title ?? title.raw
    const changed = this.applyTrackedPtyTitle(ptyId, raw, title.normalized, undefined, {
      statusOnly: true
    })
    // The chunk's session-tab fan-out carries the new status to mobile.
    if (changed && entry.applyingChunk) {
      entry.chunkTouchedSessionTabs = true
    }
  }

  /** Cancel the per-PTY title tracker (stale-title timer included) on PTY
   *  teardown so it cannot fire into pruned records. */
  protected disposePtyTitleTracker(ptyId: string): void {
    this.ptyTitleTrackersByPtyId.get(ptyId)?.tracker.dispose()
    this.ptyForegroundAgent.forget(ptyId)
    this.openCodeRunLifetime.forgetPty(ptyId)
    this.commandStartedAtByPtyId.delete(ptyId)
    this.mobileSessionTabsAgentStatusHeartbeat.removePty(ptyId)
    this.clientEvents.clearPtyTitleGate(ptyId)
    // Its tracker may have held the pane's only shown title; the flush reads it after teardown.
    this.markPaneLiveTitlesDirty(ptyId)
  }

  protected resetTrackedTerminalStateForProviderGeneration(ptyId: string): void {
    // Reused PTY ids must not inherit predecessor title/parser state.
    this.disposePtyTitleTracker(ptyId)
    this.oscTitleScanTailByPtyId.delete(ptyId)
    this.clearPtyEscapeTail(ptyId)
    this.osc7ScanTailByPtyId.delete(ptyId)
    this.agentStatusOscProcessorsByPtyId.delete(ptyId)
    this.agentPromptLifecycleByPtyId.delete(ptyId)
    this.agentPromptPermissionSequenceByPtyId.delete(ptyId)
    this.clearAgentPromptCorrelationForPty(ptyId)
    this.clearWaitBlockedCheckState(ptyId)
    const pty = this.ptysById.get(ptyId)
    if (pty) {
      pty.lastOscTitle = null
      pty.lastOscTitleAt = null
      pty.lastOscTitleEpochMs = null
      pty.titleDisplayClear = null
      pty.lastAgentStatus = null
      // Why: the prior process's first-party status would otherwise veto idle for its
      // replacement — a stale `working` keeps tui-idle unresolved on the new generation.
      pty.lastExplicitAgentStatus = null
      // Why: the prior process's live frames say nothing about the replacement,
      // so the seed a same-id restore applies must not inherit its authority.
      pty.lastAgentStatusObservedLive = false
      pty.lastAgentStatusStartedAtEpochMs = null
      pty.lastAgentStatusWorkingStartedAtEpochMs = null
      pty.lastAgentStatusEndedTurn = false
      pty.lastAgentStatusRichInvalidatedAtEpochMs = Date.now()
      pty.providerGenerationResetAtEpochMs = pty.lastAgentStatusRichInvalidatedAtEpochMs
      pty.managementTitle = null
      pty.managementTitleAt = null
      pty.waitBlockedAt = null
      pty.tailWaitState = undefined
      pty.commandPaint = undefined
    }
    for (const leaf of this.getLeavesForPty(ptyId)) {
      leaf.lastOscTitle = null
      leaf.lastOscTitleAt = null
      leaf.lastAgentStatus = null
      leaf.lastAgentStatusObservedLive = false
      leaf.waitBlockedAt = null
      leaf.tailWaitState = undefined
    }
    this.markPaneLiveTitlesDirty(ptyId)
    this.reconcileAgentStatusForEndedProcessFn?.(this.collectAgentStatusPaneKeysForPty(ptyId))
    this.primeWaitBlockedBaselineFromSeededTail(ptyId)
  }

  protected setTerminalSideEffectConsumerAvailable(available: boolean): void {
    this.terminalSideEffectLocalConsumerAvailable = available && this.onTerminalSideEffects !== null
    this.refreshTerminalSideEffectConsumerAvailability()
  }

  protected refreshTerminalSideEffectConsumerAvailability(): void {
    const nextAvailable =
      this.terminalSideEffectLocalConsumerAvailable ||
      this.countTerminalSideEffectConsumingClientEventListeners() > 0
    if (nextAvailable === this.terminalSideEffectConsumerAvailable) {
      return
    }
    this.terminalSideEffectConsumerAvailable = nextAvailable
    for (const entry of this.ptyTitleTrackersByPtyId.values()) {
      entry.tracker.setTransientSideEffectScanningEnabled(nextAvailable)
    }
  }
}
