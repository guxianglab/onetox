import {
  usageLimitContinueIdentity as identity,
  type HostUsageLimitCut
} from './structured-agent-session-usage-limit-chain'
import { runUsageLimitContinueSweep } from './structured-agent-session-usage-limit-sweep'
import type { AgentSessionStatusSummary } from '../../../../shared/agent-session/agent-session-wire'
import { UsageLimitProviderTracker } from './structured-agent-session-usage-limit-providers'
import { UsageLimitAccountHolds } from './structured-agent-session-usage-limit-account-hold'
import { UsageLimitColdCuts } from './structured-agent-session-usage-limit-cold-cuts'
import { isSignedOutContinueAllowed } from '../../../providers/accounts/automatic-switch-onward'
import {
  sendUsageLimitContinue,
  type UsageLimitContinueSendCut as Cut,
  type UsageLimitTrackedAttempt as Attempt
} from './structured-agent-session-usage-limit-send'
import {
  activeUsageLimitCut,
  isUsageLimitCutStillBlocked,
  openUsageLimitChats,
  readCleanupUsageLimitWaitForController,
  readUsageLimitCutDispositionForController,
  resolvePublishedUsageLimitState,
  usageLimitCutContinuable,
  type UsageLimitCutDisposition
} from './structured-agent-session-usage-limit-disposition'
import type { UsageLimitContinueDeps } from './structured-agent-session-usage-limit-continue-deps'

/** Sends per 10 s pass; 64 limited chats freed by one reset start over about 5 minutes. */
export const USAGE_LIMIT_CONTINUE_SENDS_PER_PASS = 2

export { readSavedUsageLimitCut } from './structured-agent-session-usage-limit-chain'

/** Scheduling is derived from the current cut; only a person's cancellation survives restart. */
export class StructuredAgentSessionUsageLimitContinue {
  private timer: ReturnType<typeof setInterval> | undefined
  private stopSettings: (() => void) | undefined
  private running = false
  private rerun = false
  private disposed = false
  private readonly pendingHoldIds = new Set<string>()
  private holdWakeScheduled = false
  private readonly attempts = new Map<string, Attempt>()
  private readonly cancelling = new Set<string>()
  private readonly holds: UsageLimitAccountHolds
  private readonly cold: UsageLimitColdCuts
  private shown = new Set<string>()
  private readonly limitedProviders: UsageLimitProviderTracker
  private readonly told = new Set<(sessionId?: string) => void>()

  /** A chat's (or, with none named, every chat's) continue may have ended without a status publish:
   *  the setting turned, or the chat closed. */
  onDispositionChange(listener: (sessionId?: string) => void): () => void {
    this.told.add(listener)
    return () => this.told.delete(listener)
  }

  constructor(private readonly deps: UsageLimitContinueDeps) {
    this.holds = new UsageLimitAccountHolds(deps.agentHasOpenWork)
    this.cold = new UsageLimitColdCuts({ ...deps, logger: deps.host.logger })
    this.limitedProviders = new UsageLimitProviderTracker(
      deps.host.usageLimitAutoContinue?.setUsageLimitedProviders
    )
  }

  start(): void {
    // Seeded, so a chat closed before the first sweep is still told closed.
    this.shown = new Set(openUsageLimitChats(this.deps.host.store))
    this.timer = setInterval(() => void this.tick(), 10_000)
    this.timer.unref?.()
    let prev = this.enabled()
    this.stopSettings = this.deps.host.usageLimitAutoContinue?.subscribe(() => {
      const enabled = this.enabled()
      if (enabled !== prev) {
        this.told.forEach((listener) => listener())
        prev = enabled
        if (!enabled) {
          void this.tick()
        }
        void this.publishScheduled().catch((error: unknown) =>
          this.warn('publishing usage-limit schedules failed', error)
        )
      }
    })
  }

  private warn(message: string, error: unknown): void {
    this.deps.host.logger.warn(message, { scope: 'usage-limit-continue', error })
  }

  private enabled = (): boolean => this.deps.host.usageLimitAutoContinue?.isEnabled() === true
  private activeCut = (id: string, read: HostUsageLimitCut | null) =>
    activeUsageLimitCut(this.deps.host.store.getRecord(id), read)

  private async publishScheduled(): Promise<void> {
    for (const id of this.deps.sessions.keys()) {
      const cut = await this.cold.readForSweep(id)
      if (cut !== 'unreadable' && this.activeCut(id, cut)) {
        this.deps.publish(id)
      }
    }
  }

  dispose(): void {
    this.disposed = true
    clearInterval(this.timer)
    this.stopSettings?.()
    this.pendingHoldIds.clear()
    ;[this.limitedProviders, this.cold, this.attempts, this.holds].forEach((c) => c?.clear())
  }

  private wakeForHold(sessionId: string): void {
    if (this.disposed) {
      return
    }
    this.pendingHoldIds.add(sessionId)
    if (!this.holdWakeScheduled) {
      this.holdWakeScheduled = true
      queueMicrotask(() => {
        this.holdWakeScheduled = false
        if (!this.disposed && !this.running && this.pendingHoldIds.size > 0) {
          const next = new Set(this.pendingHoldIds)
          this.pendingHoldIds.clear()
          void this.runPass(next)
        }
      })
    }
  }

  private noteLimitedCut(id: string, read: HostUsageLimitCut | null): void {
    if (!this.disposed) {
      const blocked = isUsageLimitCutStillBlocked(id, read, this.holds, this.deps.now())
      this.limitedProviders.noteCut(id, blocked, this.deps.host.store)
    }
  }

  /** An opened chat reads its cut from the loaded journal; its hold stays until it is hidden. */
  forget = (id: string): void => this.cold.forget(id)

  /** Drops what the sweep keeps for chats no longer open. */
  private retainShown(visible: readonly string[]): void {
    const shown = new Set(visible)
    // A closed chat has no status publish when it never loaded: say its continue ended here.
    const closed = [...this.shown].filter((id) => !shown.has(id))
    this.shown = shown
    closed.forEach((id) => this.told.forEach((listener) => listener(id)))
    for (const id of [...this.attempts.keys()].filter((id) => !shown.has(id))) {
      this.attempts.delete(id)
    }
    ;[this.limitedProviders, this.cold, this.holds].forEach((c) => c?.retain(shown))
  }

  readState = (
    id: string,
    read: HostUsageLimitCut | null
  ): AgentSessionStatusSummary['usageLimitContinue'] => {
    const active = this.activeCut(id, read)
    this.noteLimitedCut(id, active?.signedOut ? null : active)
    const cut = active && !active.signedOut ? active : null
    const now = this.deps.now()
    if (!cut || !this.holds.schedulable(id, cut, now)) {
      return undefined
    }
    const record = this.deps.host.store.getRecord(id)
    return resolvePublishedUsageLimitState({
      cut,
      hold: this.holds.verdict(id, cut, now),
      cancel: record?.usageLimitContinueCancel,
      attempt: this.attempts.get(id),
      isEligible: () => this.eligible(id, cut),
      record,
      auto: this.deps.host.usageLimitAutoContinue,
      now
    })
  }

  isSessionCachedOrLoaded = (id: string): boolean => this.deps.sessions.has(id) || this.cold.has(id)

  readCleanupUsageLimitWait = (id: string, options?: { signal?: AbortSignal }) =>
    readCleanupUsageLimitWaitForController(
      id,
      options,
      this.deps,
      this.cold,
      this.holds,
      this.attempts,
      this.readState,
      this.eligible
    )

  /** See usageLimitCutDisposition; the cut read as the journal stands now. */
  disposition = (id: string, turnItemId: string): Promise<UsageLimitCutDisposition> =>
    readUsageLimitCutDispositionForController(
      id,
      turnItemId,
      this.deps,
      this.cold,
      this.holds,
      this.attempts,
      this.enabled
    )

  private eligible = (id: string, cut: HostUsageLimitCut): cut is Cut =>
    this.continuable(id, cut) && this.holds.schedulable(id, cut, this.deps.now())

  private continuable = (id: string, cut: HostUsageLimitCut): boolean =>
    !this.disposed &&
    usageLimitCutContinuable(this.deps.host, id, cut) &&
    isSignedOutContinueAllowed(this.deps.host, id, cut)

  private updateCancel = (
    input: { sessionId: string; turnItemId: string; resetsAt: number },
    write: (id: string, cut: { turnItemId: string; resetsAt: number }) => Promise<unknown>
  ): Promise<void> =>
    this.deps.serialize(input.sessionId, async () => {
      const read = this.activeCut(input.sessionId, await this.cold.read(input.sessionId, true))
      const cut = read ?? null
      if (!cut || identity(cut) !== identity(input)) {
        return
      }
      await write(input.sessionId, { turnItemId: input.turnItemId, resetsAt: input.resetsAt })
      this.deps.publish(input.sessionId)
    })

  cancel = (input: { sessionId: string; turnItemId: string; resetsAt: number }): Promise<void> => {
    const key = JSON.stringify([input.sessionId, identity(input)])
    this.cancelling.add(key)
    return this.updateCancel(input, this.deps.host.store.cancelUsageLimitContinue).finally(() =>
      this.cancelling.delete(key)
    )
  }

  resume = (input: { sessionId: string; turnItemId: string; resetsAt: number }): Promise<void> =>
    this.updateCancel(input, this.deps.host.store.clearUsageLimitContinueCancel)

  tick = (): Promise<void> => this.runPass()

  private async runPass(scopedIds?: ReadonlySet<string>): Promise<void> {
    if (this.disposed || this.running) {
      this.rerun ||= !this.disposed && !scopedIds
      return
    }
    this.running = true
    try {
      const visible = scopedIds ? null : openUsageLimitChats(this.deps.host.store)
      if (visible) {
        this.retainShown(visible)
        await this.cold.readUnread(visible)
      }
      await runUsageLimitContinueSweep({
        deps: this.deps,
        holds: this.holds,
        cold: this.cold,
        attempts: this.attempts,
        candidates: scopedIds ?? visible ?? [],
        scopedIds,
        sendsPerPass: USAGE_LIMIT_CONTINUE_SENDS_PER_PASS,
        activeCut: this.activeCut,
        noteLimitedCut: (id, read) => this.noteLimitedCut(id, read),
        continuable: this.continuable,
        eligible: this.eligible,
        publishScheduled: () => this.publishScheduled(),
        send: (id, cut) => this.send(id, cut)
      })
    } catch (error) {
      this.warn(
        scopedIds ? 'usage-limit held-chat sweep failed' : 'usage-limit continue sweep failed',
        error
      )
    } finally {
      this.running = false
      if (!this.disposed && this.rerun) {
        this.rerun = false
        void this.tick()
      } else if (!this.disposed && this.pendingHoldIds.size > 0) {
        const next = new Set(this.pendingHoldIds)
        this.pendingHoldIds.clear()
        void this.runPass(next)
      }
    }
  }

  private send(id: string, cut: Cut): Promise<void> {
    return sendUsageLimitContinue({
      deps: this.deps,
      holds: this.holds,
      cold: this.cold,
      attempts: this.attempts,
      eligible: this.eligible,
      id,
      cut
    })
  }
}
