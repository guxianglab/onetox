import type { RemoteRuntimeSharedControlConnectionOptions } from '../../../../shared/remote-runtime/control/remote-runtime-shared-control-types'
import type { RuntimeCapability } from '../../../../shared/remote-runtime/protocol/protocol-version'
import { ELECTRON_REMOTE_RUNTIME_CLIENT_CAPABILITIES } from '../../../../shared/remote-runtime/protocol/electron-remote-runtime-client-capabilities'
import { sharedHostKey } from '../../../../shared/remote-runtime/pairing/shared-host-keys'
import { BOTS_SHARE_WORKSPACES_CAPABILITY } from '../../../../shared/bot-runtime-capabilities'
import { isRuntimeEnvironmentCapabilityPaused } from './runtime-environment-capability-evidence'
import { isRuntimeEnvironmentManuallyDisconnected } from '../connectivity/runtime-environment-manual-disconnect'
import { handleSharedControlRefusal } from '../pairing/runtime-environment-pairing-refusal-registry'
import { traceSharedControlSocketClose } from '../status/runtime-environment-control-socket-close-trace'

/** When a shared control socket may reconnect, who answers a refused token, and where closes go. */
export function sharedControlEnvironmentPolicy(
  environmentId: string
): Pick<
  RemoteRuntimeSharedControlConnectionOptions,
  | 'clientCapabilities'
  | 'isManuallyDisconnected'
  | 'isCapabilityPaused'
  | 'onAuthenticationRejected'
  | 'onSocketClosed'
> {
  return {
    clientCapabilities: desktopRuntimeClientCapabilities(environmentId),
    isManuallyDisconnected: () => isRuntimeEnvironmentManuallyDisconnected(environmentId),
    isCapabilityPaused: () => isRuntimeEnvironmentCapabilityPaused(environmentId),
    onAuthenticationRejected: () => handleSharedControlRefusal(environmentId),
    onSocketClosed: (record) => traceSharedControlSocketClose(environmentId, record)
  }
}

/**
 * A shared agent's host is told this OneTox works in the agent's workspaces: its home is the host's
 * own, which a chats-only teammate could not list.
 */
export function desktopRuntimeClientCapabilities(
  environmentId: string
): readonly RuntimeCapability[] {
  if (sharedHostKey(environmentId)) {
    return [...ELECTRON_REMOTE_RUNTIME_CLIENT_CAPABILITIES, BOTS_SHARE_WORKSPACES_CAPABILITY]
  }
  return ELECTRON_REMOTE_RUNTIME_CLIENT_CAPABILITIES
}
