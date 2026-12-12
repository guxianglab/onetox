import type { AgentStatusObservationOrigin } from '../../../shared/agent-status/contracts/agent-status-observation'
import { resumedAcceptedTurn } from './pane-agent-turn-continuity'
import type { AgentHookEventPayload } from '../../../shared/agent-hook-listener/listener-event'
import { RelaySessionGenerations } from './server-relay-sessions'

import type { EnrichedAgentHookEventPayload, IncomingAgentHookEvent } from './server-types'

import { DshChildLivenessExpiryTimers } from '../../../shared/agent-hook-listener/providers/dsh/dsh-child-liveness-expiry-timers'
import { dshHookPaneKey } from '../../../shared/agent-hook-listener/providers/dsh/dsh-child-liveness'

import { AgentHookServerStatusApplication } from './server-status-application'

export abstract class AgentHookServerStatusRowMutation extends AgentHookServerStatusApplication {
  protected stripIngestOnlyFields(event: IncomingAgentHookEvent) {
    const {
      authorityRestartId,
      rooted: _rooted,
      liftRestartTokenFence,
      endedByUser: _endedByUser,
      ...payload
    } = event
    return { authorityRestartId, liftRestartTokenFence, payload }
  }

  protected writeAdmittedLegacyStatusRow(
    entry: EnrichedAgentHookEventPayload,
    onCommitted?: () => void
  ): boolean {
    if (!this.writeLegacyStatusRow(entry)) {
      return false
    }
    onCommitted?.()
    return true
  }

  protected preserveAcceptedTurn(
    previous: EnrichedAgentHookEventPayload | undefined,
    incoming: AgentHookEventPayload,
    before: EnrichedAgentHookEventPayload | undefined,
    origin: AgentStatusObservationOrigin,
    onCommitted?: () => void
  ): EnrichedAgentHookEventPayload | null | undefined {
    const resumed = previous && resumedAcceptedTurn(previous, incoming, origin)
    if (!resumed) {
      return null
    }
    if (!this.writeAdmittedLegacyStatusRow(resumed, onCommitted)) {
      return undefined
    }
    this.runtimeObservedStatusPaneKeys.add(resumed.paneKey)
    this.commitStatusRowMutation(before, resumed)
    this.scheduleStatusPersist()
    return resumed
  }

  protected readonly dshChildLivenessExpiry = new DshChildLivenessExpiryTimers(this.state)

  protected readonly relaySessions = new RelaySessionGenerations()

  private readonly publishRestatedRow = (row: AgentHookEventPayload): void => {
    if (this.server) {
      this.applyRestatedStatus(row)
    }
  }

  protected rearmIgnoredDshHook(source: string, body: unknown): null {
    if (source === 'dsh') {
      const paneKey = dshHookPaneKey(this.state, body, this.env)
      if (paneKey) {
        this.dshChildLivenessExpiry.arm(paneKey, this.publishRestatedRow)
      }
    }
    return null
  }

  // Every row mutation passes here, including cancellation and pane moves.
  protected override commitStatusRowMutation(
    before: EnrichedAgentHookEventPayload | null | undefined,
    after: EnrichedAgentHookEventPayload | null | undefined,
    emit = true
  ): boolean {
    if (before && (!after || before.paneKey !== after.paneKey)) {
      this.dshChildLivenessExpiry.clear(before.paneKey)
    }
    if (after) {
      this.dshChildLivenessExpiry.arm(after.paneKey, this.publishRestatedRow)
    }
    return super.commitStatusRowMutation(before, after, emit)
  }
}
