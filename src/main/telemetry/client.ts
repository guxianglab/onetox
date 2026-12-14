// Enterprise hard-slim build: the PostHog transport module was removed (Wave 3).
// Every export keeps its original signature but behaves as a no-op stub; `track`
// always reports "not captured" and no code path in this module touches the network.
// NOTE: config/scripts/desktop-build/telemetry-contracts/verify-telemetry-constants.mjs greps
// `const TELEMETRY_ENABLED = true|false`; keep that shape or update its regex.
const TELEMETRY_ENABLED = false

import type * as events from '../../shared/telemetry/telemetry-event-classification'
import type { OptInVia } from '../../shared/telemetry/schemas/telemetry-property-schemas'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { Store } from '../persistence/loading-store/store'

export type StartScheduler = (start: () => void) => void

export function initTelemetry(_store: Store, _scheduleStart: StartScheduler): void {}

export const isTelemetryInitialized = (): boolean => false

export const telemetrySettings = (): GlobalSettings['telemetry'] | undefined => undefined

/** Lets producers avoid preparing usage payloads when transmission is disabled. */
export function isTelemetryEnabled(): boolean {
  return TELEMETRY_ENABLED
}

const admissionListeners = new Set<() => void>()

export function onTelemetryAvailable(listener: () => void): () => void {
  // Telemetry never becomes available in enterprise builds; the listener is registered but never fires.
  admissionListeners.add(listener)
  return () => {
    admissionListeners.delete(listener)
  }
}

export function track<N extends events.EventName>(_name: N, _props: events.EventProps<N>): boolean {
  return false
}

export async function setOptIn(_via: OptInVia, _optedIn: boolean): Promise<void> {}

export async function persistBannerAcknowledgeWithoutEmitting(): Promise<void> {}

export function trackAppOpenedOnce(): void {}

export async function shutdownTelemetry(): Promise<void> {}

export function _setStoreForTests(_store: Store | null): void {}
