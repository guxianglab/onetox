import { arch as osArch, platform as osPlatform, release as osRelease } from 'node:os'
import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import type { CommonProps, EventName } from '../../shared/telemetry/telemetry-event-classification'
import { recordSharingAtLaunch, resolveConsent, type ConsentState } from './consent'
import type { Store } from '../persistence/loading-store/store'
import { onTeamCapabilitiesInvalidated } from '../orca-profiles/cloud-auth/active-team-capabilities'

export type PostHogCaptureMessage = {
  distinctId: string
  event: string
  uuid?: string
  timestamp?: Date
  properties?: Record<string, unknown>
}

export type PostHogClientLike = {
  optedOut: boolean
  optOut(): Promise<void> | void
  optIn(): Promise<void> | void
  capture(message: PostHogCaptureMessage): void
  flush(): Promise<void>
  shutdown(shutdownTimeoutMs?: number): Promise<void>
  on(event: string, listener: (payload: unknown) => void): () => void
}

const OPT_OUT_CAPTURE_ENQUEUE_TIMEOUT_MS = 1_000
export const POSTHOG_FLUSH_AT = 20
export const POSTHOG_FLUSH_INTERVAL_MS = 10_000

export function buildCommonProps(
  installId: string,
  sid: string,
  channel: 'stable' | 'rc'
): CommonProps {
  // Let authoritative max(64) validation drop overlong versions; truncation would hide invalid data.
  return {
    app_version: getAppEnvironment().getVersion(),
    platform: osPlatform(),
    arch: osArch(),
    os_release: osRelease(),
    install_id: installId,
    session_id: sid,
    orca_channel: channel
  }
}

export function waitForCaptureEnqueue(
  client: PostHogClientLike,
  event: EventName,
  uuid: string
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    let stopListening: (() => void) | null = null
    let timeout: ReturnType<typeof setTimeout> | null = null

    const settle = (enqueued: boolean): void => {
      if (settled) {
        return
      }
      settled = true
      if (timeout) {
        clearTimeout(timeout)
      }
      stopListening?.()
      resolve(enqueued)
    }

    // Node SDK capture enqueues asynchronously; observe its event before opting out.
    stopListening = client.on('capture', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') {
        return
      }
      if (
        'event' in payload &&
        payload.event === event &&
        'uuid' in payload &&
        payload.uuid === uuid
      ) {
        settle(true)
      }
    })

    timeout = setTimeout(() => settle(false), OPT_OUT_CAPTURE_ENQUEUE_TIMEOUT_MS)
  })
}

/** Reapply SDK opt-out each boot for disabled users. Keep pending-banner SDK enabled so the direct Turn Off capture can enqueue before optOut. */
export function shouldOptOutSdkAtInit(consent: ConsentState): boolean {
  return consent.effective === 'disabled'
}

export function loadPostHogSdk(): Promise<void> {
  return Promise.resolve()
}

export const isPostHogSdkLoaded = (): boolean => false

export function createPostHogClient(_writeKey: string, _consent: ConsentState): PostHogClientLike {
  throw new Error('PostHog SDK is disabled in hard-slim builds')
}

/** Keeps an initialized PostHog client's opt-state aligned with live cloud teamPolicy.disableTelemetry updates. */
export function observeTeamPolicyConsentSync(args: {
  getClient: () => PostHogClientLike | null
  /** Null once telemetry is shutting down or has no store. */
  getStore: () => Store | null
  isStartDeferred: () => boolean
  onTelemetryEnabled: () => void
}): () => void {
  const readConsent = (): ConsentState | null => {
    const store = args.getStore()
    return store ? resolveConsent(store.getSettings()) : null
  }
  let lastEffective = readConsent()?.effective
  const sync = (): void => {
    const store = args.getStore()
    if (!store) {
      return
    }
    // Stamp the off/on change before anything can send, so days from while sharing was off stay unsent.
    recordSharingAtLaunch(store)
    const consent = resolveConsent(store.getSettings())
    const becameEnabled = consent.effective === 'enabled' && lastEffective !== 'enabled'
    lastEffective = consent.effective
    const client = args.getClient()
    if (!client) {
      // Capabilities invalidate on every session refresh; only a real change re-admits listeners.
      if (args.isStartDeferred() && becameEnabled) {
        args.onTelemetryEnabled()
      }
      return
    }
    const shouldOptOut = shouldOptOutSdkAtInit(consent)
    if (shouldOptOut && !client.optedOut) {
      void Promise.resolve(client.optOut())
        .then(() => {
          const latest = readConsent()
          if (
            args.getClient() === client &&
            latest &&
            !shouldOptOutSdkAtInit(latest) &&
            client.optedOut
          ) {
            sync()
          }
        })
        .catch((err: unknown) => {
          console.warn('[telemetry] failed to opt out PostHog SDK after policy change:', err)
        })
    } else if (!shouldOptOut && client.optedOut) {
      void Promise.resolve(client.optIn())
        .then(() => {
          const latest = readConsent()
          if (args.getClient() !== client || !latest) {
            return
          }
          if (shouldOptOutSdkAtInit(latest)) {
            if (!client.optedOut) {
              sync()
            }
            return
          }
          if (!client.optedOut && latest.effective === 'enabled') {
            args.onTelemetryEnabled()
          }
        })
        .catch((err: unknown) => {
          console.warn('[telemetry] failed to opt in PostHog SDK after policy change:', err)
        })
    }
  }
  return onTeamCapabilitiesInvalidated(sync)
}
