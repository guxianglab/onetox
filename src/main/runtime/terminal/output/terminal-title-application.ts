import type { AgentStatus } from '../../../../shared/agent-status/title/agent-title-core'
import type { TerminalTitleFactMeta } from '../../../../shared/terminal/output/terminal-output-side-effects'
import { terminalTitleBlocksExplicitAgentStatus } from '../../workspaces/process-listing/runtime-worktree-status-projection'
import { agentStatusTakesTypedInput } from '../../orchestration/mailbox/routing/mailbox-owner'
import { OrcaRuntimeWithApplyTrackedPtyTitle } from './terminal-title-observation'

// Why: Claude fires PermissionRequest just before it reports the block; older wait hooks belong to other prompts.
const PERMISSION_HOOK_LEAD_MS = 5_000

/** Applies one observed OSC title to the PTY and leaf records, and re-checks
 *  what the display clear stands for. Split from the observation mixin to stay
 *  inside the per-file budget; the retained behavior is unchanged. */
export abstract class OrcaRuntimeWithApplyObservedPtyTitle extends OrcaRuntimeWithApplyTrackedPtyTitle {
  /** Apply one observed OSC title (raw form) to the PTY and leaf records.
   *  Returns true when what the PTY shows changed: its record, or its display-only clear. */
  protected applyTrackedPtyTitle(
    ptyId: string,
    rawTitle: string,
    normalizedTitle: string,
    meta?: TerminalTitleFactMeta,
    /** `statusOnly`: no title was observed, so title evidence, clocks and display stay as they are.
     *  `status`: the agent reported its status some other way, so the title is not classified.
     *  `deliverPendingMail`: false when the caller owns a filtered delivery batch. */
    options: { statusOnly?: boolean; status?: AgentStatus; deliverPendingMail?: boolean } = {}
  ): boolean {
    const { statusOnly = false, status, deliverPendingMail = true } = options
    if (meta?.staleWorkingTitleClear) {
      return this.applyStaleWorkingTitleClear(ptyId, rawTitle, normalizedTitle)
    }
    // Classify raw titles but store normalized labels to collapse spinner churn (#7880). Identity-only cursor titles affect display without activity evidence (#10258).
    const identityOnlyTitle = this.isLiveCursorNativeTitle(rawTitle, meta)
    const recordedTitle = statusOnly
      ? (this.ptysById.get(ptyId)?.lastOscTitle ?? null)
      : identityOnlyTitle
        ? null
        : normalizedTitle
    const agentStatus =
      status ?? (identityOnlyTitle ? null : this.classifyPtyTitleStatus(ptyId, rawTitle))
    // Why before retiring the clear: the lifecycle counts a turn from the status the clear showed.
    this.recordAgentPromptLifecycleState(ptyId, agentStatus)
    let ptyRecordChanged = false
    let ptyInputEdge = false
    const pty = this.ptysById.get(ptyId)
    if (pty) {
      const prevStatus = pty.lastAgentStatus
      const prevTitle = pty.lastOscTitle
      // Mail goes to a terminal taking input, at rest or mid-turn, so offer it when the terminal starts
      // taking input (first live status after seed/respawn included); idle titles re-offer upgrades (#12536).
      ptyInputEdge =
        agentStatusTakesTypedInput(agentStatus) &&
        (prevStatus !== agentStatus ||
          !pty.lastAgentStatusObservedLive ||
          (agentStatus === 'idle' && !statusOnly && prevTitle !== recordedTitle))
      const observedAt = this.nextTitleObservationSequence()
      const observedAtEpochMs = identityOnlyTitle ? null : Date.now()
      // A fresh title retires a stale-working display clear, so the row shows the agent again.
      const retiresDisplayClear = !statusOnly && pty.titleDisplayClear != null
      const retiredDisplayTitle = pty.titleDisplayClear?.title
      if (!statusOnly) {
        pty.titleDisplayClear = null
        pty.lastOscTitle = recordedTitle
        pty.lastOscTitleAt = identityOnlyTitle ? null : observedAt
        pty.lastOscTitleEpochMs = observedAtEpochMs
      }
      pty.lastAgentStatus = agentStatus
      pty.lastAgentStatusObservedLive = true
      if (prevStatus === 'working' && agentStatus === null) {
        this.confirmPtyAgentExit(ptyId, true)
      }
      const titleBlocksHooks =
        identityOnlyTitle || terminalTitleBlocksExplicitAgentStatus(recordedTitle)
      if (titleBlocksHooks || prevStatus !== agentStatus) {
        pty.permissionWaitHookedAfterEpochMs =
          !titleBlocksHooks && agentStatus === 'permission' && observedAtEpochMs !== null
            ? Math.max(
                pty.lastAgentStatusRichInvalidatedAtEpochMs ?? 0,
                pty.lastAgentStatusStartedAtEpochMs ?? 0,
                observedAtEpochMs - PERMISSION_HOOK_LEAD_MS
              )
            : undefined
      }
      if (prevStatus !== agentStatus) {
        pty.lastAgentStatusStartedAtEpochMs = observedAtEpochMs
        // Blocked or statusless titles mid-turn keep the turn; only an idle title means at rest.
        if (prevStatus === 'working' || prevStatus === 'idle') {
          pty.lastAgentStatusEndedTurn = prevStatus === 'working'
        }
        if (agentStatus === 'working') {
          pty.lastAgentStatusWorkingStartedAtEpochMs = observedAtEpochMs
        }
      }
      if (prevStatus !== agentStatus || retiresDisplayClear) {
        this.onTitleAgentStatusChanged()
      }
      if (
        titleBlocksHooks ||
        (prevStatus !== null && agentStatus !== null && prevStatus !== agentStatus)
      ) {
        pty.lastAgentStatusRichInvalidatedAtEpochMs = observedAtEpochMs ?? Date.now()
      }
      if (!statusOnly && identityOnlyTitle) {
        pty.managementTitle = null
        pty.managementTitleAt = null
      } else if (!statusOnly) {
        this.setPtyManagementTitleFromObservedTitle(pty, normalizedTitle, observedAt)
      }
      ptyRecordChanged = prevTitle !== recordedTitle || prevStatus !== agentStatus
      // Re-offer idle-to-idle upgrades from name-only to explicit evidence; exclude permission-to-idle and unchanged repaints to avoid tail rescans.
      if (agentStatus === 'idle' && prevStatus !== 'permission' && ptyRecordChanged) {
        this.resolvePtyTuiIdleWaiters(pty, ptyId)
      }
      // Retiring a display clear changes the shown title even when the native title and status repeat.
      ptyRecordChanged ||= retiresDisplayClear && retiredDisplayTitle !== recordedTitle
      const shouldDelayMobileSnapshot =
        ptyRecordChanged &&
        this.shouldDelayPtyBackedMobileSnapshotForForegroundAgent(pty, normalizedTitle)
      let foregroundRefresh: Promise<boolean> | undefined
      // Why: gate on an actual status transition — braille spinner frames
      // mutate the title every tick, so probing per-title-change would stream
      // a foreground query per frame during active work.
      if (prevStatus !== agentStatus) {
        foregroundRefresh = this.ptyForegroundAgent.refresh(ptyId, observedAt)
      } else if (shouldDelayMobileSnapshot) {
        // Why: same-status compatible title changes can arrive before the
        // foreground owner probe settles; publishing them would flicker.
        foregroundRefresh = this.getPendingForegroundAgentRefreshForTitle(ptyId, observedAt)
      }
      if (foregroundRefresh && shouldDelayMobileSnapshot) {
        // Why: report "unchanged" so the per-chunk batch skips the mobile
        // snapshot fan-out; the delayed publish fires when the probe settles.
        ptyRecordChanged = false
        this.delayPtyBackedMobileSnapshotForForegroundAgent(ptyId, observedAt, foregroundRefresh)
      }
    }
    if (agentStatus === 'working' || agentStatus === 'permission') {
      this.orchestrationMailboxPointerDelivery.observeAgentWorking(ptyId)
    } else if (agentStatus === 'idle') {
      this.orchestrationMailboxPointerDelivery.observeAgentIdle(ptyId)
    }
    for (const leaf of this.getLeavesForPty(ptyId)) {
      // Retain live titles for worktree.ps recomputation, including shell titles that clear stale working state (#1437).
      if (!statusOnly) {
        leaf.lastOscTitle = recordedTitle
        leaf.lastOscTitleAt = identityOnlyTitle ? null : this.nextTitleObservationSequence()
      }
      leaf.lastAgentStatus = agentStatus
      leaf.lastAgentStatusObservedLive = true
    }
    if (ptyInputEdge && deliverPendingMail) {
      this.deliverPendingMessagesForPty(ptyId)
    }
    return ptyRecordChanged
  }

  /** Stale-working clears are display guesses, never readiness/delivery evidence; refresh foreground process and exit/completion evidence without changing title/status records or waiters. */
  private applyStaleWorkingTitleClear(
    ptyId: string,
    rawTitle: string,
    normalizedTitle: string
  ): boolean {
    const pty = this.ptysById.get(ptyId)
    if (!pty) {
      return false
    }
    const nativeStatus = pty.lastAgentStatus
    const clearedStatus = this.classifyPtyTitleStatus(ptyId, rawTitle)
    const observedAt = this.nextTitleObservationSequence()
    const previousTitle = pty.titleDisplayClear?.title ?? pty.lastOscTitle
    pty.titleDisplayClear = { title: normalizedTitle, observedAt, observedAtEpochMs: Date.now() }
    if (nativeStatus === 'working' && clearedStatus === null) {
      this.confirmPtyAgentExit(ptyId, true)
    }
    if (nativeStatus === clearedStatus) {
      return previousTitle !== normalizedTitle
    }
    this.onTitleAgentStatusChanged()
    const foregroundRefresh = this.ptyForegroundAgent.refresh(ptyId, observedAt)
    if (this.shouldDelayPtyBackedMobileSnapshotForForegroundAgent(pty, normalizedTitle)) {
      this.delayPtyBackedMobileSnapshotForForegroundAgent(ptyId, observedAt, foregroundRefresh)
      return false
    }
    return true
  }
}
