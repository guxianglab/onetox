import { OrcaRuntimeWithGetUnpersistedTrackedTitleForPty } from './terminal-title-tracker'

import type { RuntimePtyWorktreeRecord } from '../records/runtime-terminal-state-records'
import type { AgentStatus } from '../../../../shared/agent-status/title/agent-title-core'
import type { TerminalTitleFactMeta } from '../../../../shared/terminal/output/terminal-output-side-effects'
import { detectAgentStatusFromTitle } from '../../../../shared/agent-status/title/agent-title-status'
import { jcodePaneTitleStatus } from '../../../../shared/agent-status/title/providers/jcode-terminal-title'
import { agentStatusTakesTypedInput } from '../../orchestration/mailbox/routing/mailbox-owner'

import {
  OSC7_PREFIX,
  extractLastOsc7Uri,
  extractOscScanTail,
  osc7ScanTailMayContinue
} from '../../../daemon/emulation/osc7-uri-extraction'
import { createTrailingMarkerPrefixFinder } from '../../../../shared/terminal/output/trailing-marker-prefix'
import { parseFileUriPathParts } from '../../../daemon/emulation/osc7-file-uri'
import { extractUncShareHost } from '../../../../shared/file-access/unc-host'
import { splitWorktreeIdForFilesystem } from '../../../../shared/worktree/id'
import { isWindowsAbsolutePathLike } from '../../../../shared/file-access/cross-platform-path'
import type { ProcessedAgentStatusChunk } from '../../../../shared/agent-status/transport/agent-status-osc'
import {
  mapExplicitAgentStateToRuntimeTerminalStatus,
  terminalTitleBlocksExplicitAgentStatus
} from '../../workspaces/process-listing/runtime-worktree-status-projection'
import { programStatusStateOutlivesProgram } from '../../../../shared/program-status/protocol'
import type { ParsedAgentStatusPayload } from '../../../../shared/agent-status/contracts/agent-status-types'
import { isAgentStatusHeldOpenByChildWork } from '../../../../shared/agent-status/lifecycle/agent-lead-status-fold'
import { AGENT_STATUS_STALE_AFTER_MS } from '../../../../shared/agent-status/contracts/agent-status-freshness'
import { lapsedProgramStatusChildHold } from '../../../../shared/program-status/agent-status-projector'

// Why: programs report only changes, so a long `working` renews its row inside AGENT_STATUS_STALE_AFTER_MS.
const PROGRAM_STATUS_LEASE_RENEWAL_MS = 10 * 60 * 1000
// Why: the last renewal tick before the row would decay settles an unrefreshed child hold.
// A Pi hook row still listing live children outranks this settle (see programStatusHookYieldEndsAt).
const PROGRAM_STATUS_CHILD_HOLD_LAPSE_MS =
  AGENT_STATUS_STALE_AFTER_MS - PROGRAM_STATUS_LEASE_RENEWAL_MS
const findOsc7PrefixCarry = createTrailingMarkerPrefixFinder(OSC7_PREFIX)
// Why: Claude fires PermissionRequest just before it reports the block; older wait hooks belong to other prompts.
const PERMISSION_HOOK_LEAD_MS = 5_000

export abstract class OrcaRuntimeWithCreateTerminalSideEffectCommandCodeDetector extends OrcaRuntimeWithGetUnpersistedTrackedTitleForPty {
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

  /** Each live OSC 7501 program's latest row payload; renewed while its PTY keeps a live facet. */
  private readonly liveProgramStatusPayloadByPtyId = new Map<
    string,
    { payload: ParsedAgentStatusPayload; trackedAt: number }
  >()
  private programStatusLeaseTimer: ReturnType<typeof setInterval> | null = null

  protected extractLastOsc7CwdForPty(
    ptyId: string,
    data: string
  ): { path: string; hostname: string } | null {
    let previousTail = this.osc7ScanTailByPtyId.get(ptyId)
    if (previousTail && !osc7ScanTailMayContinue(previousTail, data)) {
      // A dead introducer fragment holds no report; drop it so this chunk keeps the fast path.
      this.osc7ScanTailByPtyId.delete(ptyId)
      previousTail = undefined
    }
    if (!previousTail && !data.includes(OSC7_PREFIX)) {
      // Carry a split introducer so the next chunk can complete the report.
      const prefixFragment = findOsc7PrefixCarry(data)
      if (prefixFragment) {
        this.osc7ScanTailByPtyId.set(ptyId, prefixFragment)
      }
      return null
    }
    const input = `${previousTail ?? ''}${data}`
    const scanTail = extractOscScanTail(input, 4096)
    if (scanTail.length > 0) {
      this.osc7ScanTailByPtyId.set(ptyId, scanTail)
    } else {
      this.osc7ScanTailByPtyId.delete(ptyId)
    }
    const uri = extractLastOsc7Uri(input)
    const pty = this.ptysById.get(ptyId)
    const pathFlavor = this.pathFlavorForPty(pty)
    const worktreePath = pty?.worktreeId
      ? splitWorktreeIdForFilesystem(pty.worktreeId)?.worktreePath
      : undefined
    return uri
      ? parseFileUriPathParts(uri, {
          pathFlavor,
          remotePosixAuthority: !!pty?.connectionId && pathFlavor !== 'win32',
          wslDistro: pty?.connectionId
            ? undefined
            : (this.wslDistroByPtyId.get(ptyId) ?? pty?.wslDistro ?? undefined),
          uncHost: worktreePath ? extractUncShareHost(worktreePath) : undefined
        })
      : null
  }

  protected recordOsc7MetadataForPty(
    ptyId: string,
    data: string
  ): { cwd: string | null; cwdChanged: boolean } {
    const osc7 = this.extractLastOsc7CwdForPty(ptyId, data)
    const cwd = osc7?.path ?? null
    const cwdChanged =
      cwd !== null && cwd.trim().length > 0 && this.terminalCwdByPtyId.get(ptyId) !== cwd
    if (cwdChanged) {
      this.terminalCwdByPtyId.set(ptyId, cwd)
    }
    if (osc7) {
      if (osc7.hostname) {
        this.terminalFileUriHostnameByPtyId.set(ptyId, osc7.hostname)
      } else {
        this.terminalFileUriHostnameByPtyId.delete(ptyId)
      }
    }
    return { cwd, cwdChanged }
  }

  protected pathFlavorForPty(pty?: RuntimePtyWorktreeRecord | null): 'posix' | 'win32' {
    if (!pty?.connectionId) {
      return process.platform === 'win32' ? 'win32' : 'posix'
    }
    const worktreePath = splitWorktreeIdForFilesystem(pty.worktreeId)?.worktreePath
    return worktreePath && isWindowsAbsolutePathLike(worktreePath) ? 'win32' : 'posix'
  }

  protected emitTerminalAgentStatusEvents(
    ptyId: string,
    chunk: Pick<ProcessedAgentStatusChunk, 'payloads'> & Partial<ProcessedAgentStatusChunk>,
    provenance?:
      | { origin: 'process'; yieldsToHookSince: number }
      | { renewsProgramStatusLease: true }
      | { lapsesProgramStatusChildHold: true },
    /** False for rows projected from the screen: they are not the agent's own prompt state. */
    recordsPromptLifecycle = true
  ): void {
    const facet = chunk.programStatusFacet
    if (chunk.payloads.length === 0 && facet === undefined) {
      return
    }
    if (facet !== undefined) {
      if (facet && !programStatusStateOutlivesProgram(facet.state)) {
        this.liveProgramStatusFacetPtyIds.add(ptyId)
      } else {
        this.liveProgramStatusFacetPtyIds.delete(ptyId)
      }
    }
    const targets = this.resolveTerminalAgentStatusTargets(ptyId)
    // Why before the payloads: each row this chunk publishes must already carry the program's
    // latest report, or a reader acting between the two (the 133;D drop) sees a stale facet.
    if (facet !== undefined && this.onTerminalProgramStatusFacet) {
      for (const target of targets) {
        try {
          this.onTerminalProgramStatusFacet({ ptyId, paneKey: target.paneKey, facet })
        } catch (err) {
          console.error('[runtime] terminal program status listener threw', {
            ptyId,
            paneKey: target.paneKey,
            err
          })
        }
      }
    }
    for (const payload of chunk.payloads) {
      if (chunk.programStatusPayloads?.has(payload)) {
        this.trackProgramStatusLease(ptyId, payload)
      }
      // Why not gated on a listener: the prompt lifecycle is main's own state, read by
      // terminal waits that run with no status consumer attached.
      if (recordsPromptLifecycle) {
        this.recordAgentPromptLifecycleState(
          ptyId,
          mapExplicitAgentStateToRuntimeTerminalStatus(payload.state)
        )
      }
      for (const target of targets) {
        if (!this.onTerminalAgentStatus) {
          continue
        }
        try {
          this.onTerminalAgentStatus({
            ptyId,
            ...target,
            payload,
            ...provenance,
            ...(chunk.programStatusPayloads?.has(payload) ? { fromProgramStatus: true } : {}),
            ...(chunk.programStatusRowRemovals?.has(payload)
              ? { removesProgramStatusRow: true }
              : {})
          })
        } catch (err) {
          console.error('[runtime] terminal agent status listener threw', {
            ptyId,
            paneKey: target.paneKey,
            state: payload.state,
            agentType: payload.agentType,
            err
          })
        }
      }
    }
  }

  private trackProgramStatusLease(ptyId: string, payload: ParsedAgentStatusPayload): void {
    if (payload.state === 'done') {
      this.liveProgramStatusPayloadByPtyId.delete(ptyId)
      return
    }
    this.liveProgramStatusPayloadByPtyId.set(ptyId, { payload, trackedAt: Date.now() })
    if (this.programStatusLeaseTimer === null) {
      this.programStatusLeaseTimer = setInterval(
        () => this.renewProgramStatusLeases(),
        PROGRAM_STATUS_LEASE_RENEWAL_MS
      )
      this.programStatusLeaseTimer.unref?.()
    }
  }

  private renewProgramStatusLeases(): void {
    for (const [ptyId, { payload, trackedAt }] of this.liveProgramStatusPayloadByPtyId) {
      if (!this.ptysById.has(ptyId)) {
        this.liveProgramStatusPayloadByPtyId.delete(ptyId)
        continue
      }
      // A child-held row outlives its done root's facet until children report or the hold lapses.
      if (isAgentStatusHeldOpenByChildWork(payload)) {
        if (
          this.intentionalPtyStops
            .claimExit(ptyId, this.ptysById.get(ptyId)?.incarnationId)
            .includes('reversible')
        ) {
          continue
        }
        const lapsed = lapsedProgramStatusChildHold(
          payload,
          trackedAt,
          Date.now(),
          PROGRAM_STATUS_CHILD_HOLD_LAPSE_MS
        )
        if (lapsed) {
          this.emitTerminalAgentStatusEvents(
            ptyId,
            { payloads: [lapsed], programStatusPayloads: new Set([lapsed]) },
            { lapsesProgramStatusChildHold: true }
          )
        }
        continue
      }
      // The live facet set is the authority on whether the program still runs.
      if (!this.liveProgramStatusFacetPtyIds.has(ptyId)) {
        this.liveProgramStatusPayloadByPtyId.delete(ptyId)
        continue
      }
      this.emitTerminalAgentStatusEvents(
        ptyId,
        { payloads: [payload], programStatusPayloads: new Set([payload]) },
        { renewsProgramStatusLease: true }
      )
    }
    if (this.liveProgramStatusPayloadByPtyId.size === 0 && this.programStatusLeaseTimer) {
      clearInterval(this.programStatusLeaseTimer)
      this.programStatusLeaseTimer = null
    }
  }

  override notePtyDataGap(ptyId: string, droppedChars = 0): void {
    super.notePtyDataGap(ptyId, droppedChars)
    // The gap may hold the program's end, and the fresh parser no longer knows its records.
    const entry = this.ptyTitleTrackersByPtyId.get(ptyId)
    if (entry && entry.programActivity !== null) {
      entry.tracker.endProgramActivity()
    }
    this.clearLiveProgramStatusFacet(ptyId)
  }

  /** The PTY's program ended: drop its live facet (done/error stay). Call while its panes resolve. */
  protected clearLiveProgramStatusFacet(ptyId: string): void {
    if (this.liveProgramStatusFacetPtyIds.has(ptyId)) {
      this.emitTerminalAgentStatusEvents(ptyId, { payloads: [], programStatusFacet: null })
    }
  }
}
