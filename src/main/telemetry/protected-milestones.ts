// Enterprise hard-slim build: milestone capture was removed with the telemetry transport (Wave 3).
// The exported API stays for callers in protected code; every observation is a no-op.

import type { EventName, EventProps } from '../../shared/telemetry/telemetry-event-classification'
import type { GlobalSettings } from '../../shared/settings/global-settings-types'
import type { Store } from '../persistence/loading-store/store'

export type ProtectedMilestone =
  | { name: 'first_agent_interaction'; props: EventProps<'first_agent_interaction'> }
  | { name: 'meaningful_activity_day'; props: EventProps<'meaningful_activity_day'> }

type Enqueue = (name: ProtectedMilestone['name'], props: ProtectedMilestone['props']) => void

/** Bind the telemetry session's store, capture path and live gates; each launch starts from persisted cursors. */
export function bindSession(_store: Store, _enqueue: Enqueue, _isEnabled: () => boolean): void {}

export function observationDay(_name: EventName, _now = Date.now()): number | null {
  return null
}

export function record(
  _name: ProtectedMilestone['name'],
  _props: ProtectedMilestone['props'],
  _settings: GlobalSettings,
  _day: number
): void {}

export function observeTerminalUserInput(_now = Date.now()): void {}
