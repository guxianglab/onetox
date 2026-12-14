// Enterprise hard-slim build: the mobile push gateway and its dismissal/presence stores were
// removed with `runtime/push` (Wave 3). This controller keeps the retained notification core:
// the desktop banner and sound, the runtime event fan-out (renderer subscriptions), the replay
// buffer for reconnecting clients, and attention read-frontiers for teammate read marks.
// Push registration, phone coverage and dismissal reconciliation remain as fail-closed stubs.
import { NotificationAttentionReadFrontiers } from '../../../shared/notifications/notification-attention-acknowledgement'
import {
  getEffectiveNotificationSoundId,
  type NotificationAttentionAcknowledgement,
  type NotificationSettings
} from '../../../shared/notifications/notification-settings-types'
import { reserveNotificationCooldown } from '../../../shared/notifications/notification-burst-cooldown'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import type { AgentStatusState } from '../../../shared/agent-status/contracts/agent-status-types'
import type {
  StructuredAttentionOrigin,
  StructuredAttentionState
} from '../../../shared/agent-session/view/agent-session-attention'
import type {
  MobilePushTestResult,
  MobilePushRegisterInput,
  MobilePushRegisterResult
} from '../../../shared/notifications/mobile-push-contract'
import { MobileNotificationReplayBuffer } from './mobile-notification-replay'
// Shared contract, not the dispatcher: clients typecheck this file and must not pull in Node timers.
import type { NotificationPushCoverageRequest as PushCoverageRequest } from '../../../shared/rpc-contract/notifications/notifications-params'
import { notifyRuntimeListeners } from '../events/runtime-listener-delivery'
import { getRuntimeDesktopSurface } from '../construction/runtime-desktop-surface'
import type { DeliveredNotificationIdentity } from '../../../shared/notifications/mobile-notification-identity'

export type MobileNotificationDispatchEvent = {
  type: 'notification'
  legacySocketAllowed?: boolean
  desktopAllowed?: boolean
  desktopAway?: boolean
  emittedAt?: number
  source: 'agent-task-complete' | 'terminal-bell' | 'test' | 'plugin'
  title: string
  body: string
  worktreeId?: string
  workspaceExecutionHostId?: ExecutionHostId | null
  /** The pane the client opens on tap; old clients ignore it and open the workspace's default tab. */
  paneKey?: string
  /** See `NotificationDispatchRequest.executionHost`; old clients ignore it and open the desktop's. */
  executionHost?: `runtime:${string}`
  notificationId?: string
  notificationSeq?: number
  notificationEpoch?: string
  // Additive state distinguishes input-needed from finished in push; old clients ignore it.
  agentState?: AgentStatusState
  /** See `NotificationDispatchRequest.attentionKey`: cooldowns key on it instead of the workspace. */
  attentionKey?: string
  structuredOrigin?: StructuredAttentionOrigin
}

export type MobileNotificationDismissEvent = {
  type: 'dismiss'
  notificationId: string
  notificationSeq?: number
  notificationEpoch?: string
  dismissedDelivery?: DeliveredNotificationIdentity
}

export type MobileNotificationEvent =
  | MobileNotificationDispatchEvent
  | MobileNotificationDismissEvent

/** A push gateway, once registered; enterprise builds never set one, so every call fails closed. */
export type MobilePushRegistrar = {
  test(deviceId: string): Promise<MobilePushTestResult>
  register(input: MobilePushRegisterInput): Promise<MobilePushRegisterResult>
  unregister(deviceId: string): Promise<{ unregistered: boolean }>
  coveredTokenDigests(request: PushCoverageRequest): Promise<string[]>
}

/** Host news for its owner with no agent turn behind it; `id` keys its cooldown and its phone notice. */
export type OwnerNotice = {
  id: string
  title: string
  body: string
  /** Where a tap on a phone or a click on the desktop banner opens. */
  worktreeId?: string
  paneKey?: string
  /** False when the phone already hears it another way, like a failed turn's own push. */
  phone?: false
  /** False when this host's windows already show it, like an access request's toast. */
  desktop?: false
}

export class RuntimeMobileNotificationController {
  private readonly ownerNoticeCooldown = new Map<string, number>()
  private readonly attentionReads = new NotificationAttentionReadFrontiers()
  private readonly listeners = new Set<(event: MobileNotificationEvent) => void>()
  private readonly legacyCooldown = new Map<string, number>()
  private readonly replay = new MobileNotificationReplayBuffer()

  configureDismissalStore(_userDataPath: string): void {
    // No phone dismissal store in enterprise builds.
  }

  /** Waits for the pending dismissal write without closing the store. */
  flushDismissals(): Promise<void> {
    return Promise.resolve()
  }

  closeDismissals(): Promise<void> {
    return Promise.resolve()
  }

  reconcileDismissedPushes(
    _delivered: readonly DeliveredNotificationIdentity[]
  ): DeliveredNotificationIdentity[] {
    return []
  }

  setPushRegistrar(_registrar: MobilePushRegistrar | null): void {
    // No push gateway in enterprise builds; registration answers below fail closed.
  }

  async registerPushDevice(_input: MobilePushRegisterInput): Promise<MobilePushRegisterResult> {
    return { registered: false, reason: 'gateway_unreachable' }
  }

  async testPushDevice(_deviceId: string): Promise<MobilePushTestResult> {
    return { accepted: false, reason: 'unavailable' }
  }

  async unregisterPushDevice(_deviceId: string): Promise<{ unregistered: boolean }> {
    return { unregistered: false }
  }

  /** The subset of these phones this host pushes itself; none, without a gateway. */
  async coveredPushTokenDigests(_request: PushCoverageRequest): Promise<string[]> {
    return []
  }

  /** `bindForget` runs for a connection without a live report, before it is recorded. */
  reportDesktopClientPresence(
    _connectionId: string,
    _away: boolean,
    _bindForget: (forget: () => void) => void
  ): void {
    // No phone presence tracking in enterprise builds; every host reads as desktop-present.
  }

  // Unknown must not silence clients; without presence tracking the desktop surface decides alone (#31570).
  private resolveDesktopAway(): boolean | undefined {
    const surface = getRuntimeDesktopSurface()
    return surface.isAwayForMobileNotifications ? surface.isAwayForMobileNotifications() : true
  }

  onDispatched(listener: (event: MobileNotificationEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getListenerCount(): number {
    return this.listeners.size
  }

  dispatch(event: MobileNotificationEvent): void {
    if (event.type === 'notification') {
      if (this.attentionReads.covers({ ...event, origin: event.structuredOrigin })) {
        return
      }
      // Decide once before recording so reconnect and buffer eviction cannot reset cooldown.
      const legacySocketAllowed =
        event.desktopAllowed !== false &&
        (event.emittedAt === undefined ||
          reserveNotificationCooldown(
            this.legacyCooldown,
            JSON.stringify([
              event.executionHost,
              event.attentionKey ?? event.worktreeId ?? 'global'
            ]),
            event.emittedAt
          ))
      event = {
        ...event,
        legacySocketAllowed,
        desktopAway: this.resolveDesktopAway()
      }
    }
    const seq = this.replay.record(event)
    notifyRuntimeListeners(
      this.listeners,
      (listener) =>
        listener({
          ...event,
          notificationSeq: seq,
          notificationEpoch: this.replay.epoch
        }),
      'mobile-notification'
    )
  }

  getMissedSince(lastSeenSeq: number, epoch?: string) {
    return this.replay.getMissedSince(lastSeenSeq, epoch)
  }

  getEpoch(): string {
    return this.replay.epoch
  }

  dismiss(notificationId: string): void {
    this.dispatch({ type: 'dismiss', notificationId })
  }

  acknowledgeAttention(
    acknowledgement: NotificationAttentionAcknowledgement,
    executionHost?: MobileNotificationDispatchEvent['executionHost']
  ): void {
    this.attentionReads.accept(acknowledgement, executionHost)
  }

  reconcileStructuredPromptAttention(_state: StructuredAttentionState): void {
    // Retirements were driven by the phone dismissal store, which enterprise builds never keep.
  }

  async dispatchPlugin(input: {
    pluginId: string
    title: string
    body?: string
  }): Promise<{ delivered: boolean }> {
    const title = `${input.pluginId}: ${input.title}`
    const body = input.body ?? ''
    let delivered = false
    try {
      delivered = getRuntimeDesktopSurface().showNotification({ title, body })
    } catch {
      // Headless runtimes still relay the notification to connected clients.
    }
    this.dispatch({ type: 'notification', source: 'plugin', title, body })
    return { delivered }
  }

  /**
   * A desktop banner, under the notifications switch, once per cooldown for each id. The event
   * also fans out to connected clients, which render their own surfaces from it.
   */
  dispatchOwnerNotice(
    notice: OwnerNotice,
    settings:
      | Pick<
          NotificationSettings,
          'enabled' | 'customSoundId' | 'customSoundPath' | 'customSoundVolume'
        >
      | undefined
  ): void {
    const now = Date.now()
    if (
      settings?.enabled === false ||
      !reserveNotificationCooldown(this.ownerNoticeCooldown, notice.id, now)
    ) {
      return
    }
    const { id, title, body, worktreeId, paneKey } = notice
    if (notice.desktop !== false) {
      const sound = settings && {
        id: getEffectiveNotificationSoundId(settings),
        volume: settings.customSoundVolume
      }
      try {
        getRuntimeDesktopSurface().showNotification({ title, body, sound, worktreeId, paneKey })
      } catch {
        // Headless runtimes still relay the notice to connected clients.
      }
    }
    if (notice.phone === false) {
      return
    }
    this.dispatch({
      type: 'notification',
      emittedAt: now,
      source: 'plugin',
      title,
      body,
      ...(worktreeId ? { worktreeId } : {}),
      ...(paneKey ? { paneKey } : {}),
      notificationId: id,
      attentionKey: id
    })
  }
}
