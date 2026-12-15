/**
 * How a project's runtime host mark reads: any connection state other than disconnected is
 * connected; only a failed attempt or lost contact reads red.
 */
import type { RuntimeHostConnectionState } from '../../../../../shared/remote-runtime/host-status/runtime-host-connection-state'

export type RuntimeHostMarkState = 'connected' | 'disconnected'

/** The card mark's two looks; Connect affordances keep runtimeHostConnectionStateForEntry. */
export function runtimeHostMarkState(
  connection: RuntimeHostConnectionState
): RuntimeHostMarkState {
  return connection !== 'disconnected' ? 'connected' : 'disconnected'
}
