import type { DaemonPtyRouterDataEvent } from '../../protocol/daemon-pty-router-events'
import { emitPtyListeners } from './daemon-pty-listener-emission'
import type { PtyIncarnationId } from '../../../../shared/terminal/pty/lifecycle/pty-incarnation'
import { DaemonPtySessionInventory } from './daemon-pty-session-inventory'
import { CLEAN_DISCONNECT_PROTOCOL_VERSION } from '../../protocol/daemon-protocol-version'
import { requestClientIdleRetirement } from '../routing/daemon-legacy-idle-retirement'
import type { DaemonIdleRetirementResult } from './daemon-pty-runtime-state'
import type {
  PtyBackgroundStreamEvent,
  PtyWriteUnavailableEvent
} from '../../../providers/pty/events'
import { settleRetiredProviderRelayStart } from '../../../provider-relay/provider-relay-ownership'

function removeListener<T>(listeners: T[], listener: T): void {
  const index = listeners.indexOf(listener)
  if (index !== -1) {
    listeners.splice(index, 1)
  }
}

export abstract class DaemonPtyEventSubscriptions extends DaemonPtySessionInventory {
  private retiredInstance: string | undefined
  private releaseRetiredFenceOnSuccessor = false
  private readonly removeRetirementReconnectListener = this.client.connectedListeners.add(() =>
    this.reconcileRetiredAdmission()
  )
  private idleRetirement: {
    expectedInstance: string | undefined
    canDispatch: (() => boolean) | undefined
    request: Promise<DaemonIdleRetirementResult>
  } | null = null

  onData(callback: (payload: DaemonPtyRouterDataEvent) => void): () => void {
    this.dataListeners.push(callback)
    return () => removeListener(this.dataListeners, callback)
  }

  onBackgroundStreamEvent(callback: (payload: PtyBackgroundStreamEvent) => void): () => void {
    this.backgroundStreamListeners.push(callback)
    return () => removeListener(this.backgroundStreamListeners, callback)
  }

  onReplay(_callback: (payload: { id: string; data: string }) => void): () => void {
    return () => {}
  }

  onExit(
    callback: (payload: { id: string; code: number; incarnationId?: PtyIncarnationId }) => void
  ): () => void {
    this.exitListeners.push(callback)
    return () => removeListener(this.exitListeners, callback)
  }

  onWriteUnavailable(callback: (payload: PtyWriteUnavailableEvent) => void): () => void {
    this.writeUnavailableListeners.push(callback)
    return () => removeListener(this.writeUnavailableListeners, callback)
  }

  protected emitWriteUnavailable(id: string, lostConnection?: number): void {
    const event: PtyWriteUnavailableEvent =
      lostConnection === undefined ? { id } : { id, lostConnection }
    emitPtyListeners(this.writeUnavailableListeners, (listener) => {
      try {
        listener(event)
      } catch (error) {
        // Renderer notification failure must not cancel recovery or erase write evidence.
        console.warn('[daemon] Write unavailable listener failed:', error)
      }
    })
  }

  dispose(): void {
    this.removeRetirementReconnectListener()
    this.staleBundleRecheck.cancel()
    this.respawnAdoptionClosed = true
    this.sessionsAwaitingDaemonRecovery.clear()
    this.writeRecoveryAttempted = false
    this.releasePendingRespawnAdoptionLease()
    this.stopCheckpointTimer()
    this.dirtySessionVersions.clear()
    this.lastFullCheckpointAt.clear()
    this.sessionsNeedingFullCheckpoint.clear()
    this.sessionsNeedingLiveCheckpoint.clear()
    this.sessionsNeedingContinuityCheckpoint.clear()
    this.overlayDeadlineWarnedSessionIds.clear()
    this.periodicDeadlineWarnedSessionIds.clear()
    this.nonFinalAdmissionDeniedSessionIds.clear()
    this.coldRestoreCache.clear()
    this.pausedProducerSessionIds.clear()
    this.producerResumesOwedOnReconnect.clear()
    this.identityChangeListeners.length = 0
    this.removeEventListener?.()
    this.removeEventListener = null
    // Daemon-side teardown writes final checkpoints; adapter disposal marks history ended to prevent false restores.
    if (this.historyManager) {
      void this.historyManager
        .dispose()
        .catch((err) => console.warn('[history] dispose failed:', err))
    }
    this.client.disconnect()
  }

  async establishLifecycleLease(): Promise<void> {
    if (this.protocolVersion < CLEAN_DISCONNECT_PROTOCOL_VERSION) {
      return
    }
    // An authenticated pair cancels adoption timeout and lets even an unused adapter retire its empty daemon.
    await this.client.ensureConnected()
    this.recordAuthenticatedIdentity()
  }

  async requestIdleRetirement(
    expectedInstance?: string,
    canDispatch?: () => boolean
  ): Promise<DaemonIdleRetirementResult> {
    const instance = this.client.getDaemonIdentity()?.launchNonce
    if (
      (expectedInstance !== undefined && instance !== expectedInstance) ||
      canDispatch?.() === false
    ) {
      return { state: 'unverifiable' }
    }
    if (this.protocolVersion < CLEAN_DISCONNECT_PROTOCOL_VERSION) {
      return { state: 'unsupported' }
    }
    if (this.idleRetirementState === 'retiring') {
      return this.hasRetiredForIdle() ? { state: 'retiring' } : { state: 'unverifiable' }
    }
    const pending = this.idleRetirement
    if (pending) {
      if (expectedInstance !== pending.expectedInstance || canDispatch !== pending.canDispatch) {
        return { state: 'unverifiable' }
      }
      const result = await pending.request
      return result.state === 'retiring' && (!this.hasRetiredForIdle() || canDispatch?.() === false)
        ? { state: 'unverifiable' }
        : result
    }
    if (
      this.disconnectOnlyPromise ||
      (this.respawnAdoptionClosed && this.idleRetirementState === 'open')
    ) {
      return { state: 'unverifiable' }
    }
    this.idleRetirementAdmissionClosed = true
    this.respawnAdoptionClosed = true
    this.idleRetirementState = 'checking'
    const request = this.finishIdleRetirementRequest(expectedInstance, canDispatch).finally(() => {
      if (this.idleRetirement?.request === request) {
        this.idleRetirement = null
      }
    })
    this.idleRetirement = { expectedInstance, canDispatch, request }
    return request
  }

  private async finishIdleRetirementRequest(
    expectedInstance: string | undefined,
    canDispatch?: () => boolean
  ): Promise<DaemonIdleRetirementResult> {
    try {
      await this.client.ensureConnected()
    } catch {
      // No retirement RPC was sent; reopen this adapter's admission.
      this.reopenAfterRefusedIdleRetirement()
      return { state: 'unverifiable' }
    }
    const instance = this.client.getDaemonIdentity()?.launchNonce
    if (
      (expectedInstance !== undefined && instance !== expectedInstance) ||
      (canDispatch && !canDispatch())
    ) {
      this.reopenAfterRefusedIdleRetirement()
      return { state: 'unverifiable' }
    }
    const result = await requestClientIdleRetirement(this.client)
    if (result.state === 'retiring') {
      this.retiredInstance = instance
      if (instance) {
        settleRetiredProviderRelayStart(instance)
      }
      this.idleRetirementState = 'retiring'
      return this.hasRetiredForIdle() ? { state: 'retiring' } : { state: 'unverifiable' }
    }
    if (result.state === 'busy') {
      this.reopenAfterRefusedIdleRetirement()
      return {
        ...result,
        admissionReopened: true
      }
    }
    // The daemon may have accepted before contact was lost; keep admission and respawn fenced.
    this.idleRetirementState = 'unverifiable'
    return result
  }

  /** True once this daemon accepted idle retirement: it is leaving and never serves again. */
  hasRetiredForIdle(): boolean {
    if (this.idleRetirementState !== 'retiring') {
      return false
    }
    const latest = this.client.getDaemonIdentity() ?? this.getLastAuthenticatedDaemonIdentity()
    return latest === null || latest.launchNonce === this.retiredInstance
  }

  /** Whether an idle-retirement attempt still refuses new terminals here. */
  isIdleRetirementAdmissionClosed(): boolean {
    return this.idleRetirementAdmissionClosed
  }

  /** Reopens admission an idle-retirement attempt fenced without retiring the daemon. */
  releaseIdleRetirementFence(): void {
    if (this.idleRetirementState === 'retiring') {
      this.releaseRetiredFenceOnSuccessor = true
      this.reconcileRetiredAdmission()
    } else if (this.idleRetirementState !== 'unverifiable' && !this.idleRetirement) {
      this.reopenAfterRefusedIdleRetirement()
    }
  }

  private reconcileRetiredAdmission(): void {
    if (
      !this.releaseRetiredFenceOnSuccessor ||
      this.retiredInstance === undefined ||
      this.disconnectOnlyPromise
    ) {
      return
    }
    const launchNonce = this.client.getDaemonIdentity()?.launchNonce
    if (launchNonce !== undefined && launchNonce !== this.retiredInstance) {
      this.reopenAfterRefusedIdleRetirement()
    }
  }

  private reopenAfterRefusedIdleRetirement(): void {
    this.idleRetirementState = 'open'
    this.retiredInstance = undefined
    this.releaseRetiredFenceOnSuccessor = false
    this.idleRetirementAdmissionClosed = false
    this.respawnAdoptionClosed = false
  }

  // Checkpoint without marking history ended so a daemon crash after app quit remains recoverable.
  async disconnectOnly(): Promise<void> {
    if (!this.disconnectOnlyPromise) {
      this.removeRetirementReconnectListener()
      this.staleBundleRecheck.cancel()
      this.respawnAdoptionClosed = true
      this.sessionsAwaitingDaemonRecovery.clear()
      this.writeRecoveryAttempted = false
      this.releasePendingRespawnAdoptionLease()
      this.disconnectOnlyPromise = this.finishDisconnectOnly([...this.keepHistoryShutdowns])
    }
    await this.disconnectOnlyPromise
  }

  protected async finishDisconnectOnly(keepHistoryShutdowns: Promise<void>[]): Promise<void> {
    // Let admitted sleep shutdowns finish recovery and kill RPCs before disconnecting their client.
    await Promise.allSettled(keepHistoryShutdowns)
    this.respawnAdoptionClosed = true
    // Await final checkpoints, including new sessions, before disconnect can reject their snapshot RPCs.
    await this.runExclusiveCheckpoint(
      async () => {
        await this.checkpointAllSessions()
      },
      { rescheduleDirty: false }
    )
    this.dirtySessionVersions.clear()
    this.lastFullCheckpointAt.clear()
    this.coldRestoreCache.clear()
    this.wslDistrosBySessionId.clear()
    this.wslPaneKeysBySessionId.clear()
    // Daemon PTYs survive disconnect; resume producers so warm reattach does not wait for a pause failsafe.
    for (const id of this.pausedProducerSessionIds) {
      this.client.notify('resumePty', { sessionId: id })
    }
    this.pausedProducerSessionIds.clear()
    this.producerResumesOwedOnReconnect.clear()
    this.removeEventListener?.()
    this.removeEventListener = null
    if (this.protocolVersion >= CLEAN_DISCONNECT_PROTOCOL_VERSION) {
      try {
        // Only the authenticated daemon can prove emptiness atomically; share a short quit-time budget.
        const deadlineMs = Date.now() + 250
        if (!this.client.isConnected()) {
          await this.client.ensureConnectedWithin(Math.max(1, deadlineMs - Date.now()))
        }
        await this.client.request('shutdownIfIdle', undefined, Math.max(1, deadlineMs - Date.now()))
      } catch {
        // Closing auth sockets still permits the daemon to retire itself once empty.
      }
    }
    this.client.disconnect()
  }
}
