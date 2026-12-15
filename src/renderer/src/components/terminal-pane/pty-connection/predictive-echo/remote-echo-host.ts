import { parseRoutableExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { PtyTransport } from '../../pty-transport/pty-transport-types'

export function isRemotePredictiveEchoHost(params: {
  executionHostId?: string | null
  connectionId?: string | null
  runtimeEnvironmentId?: string | null
}): boolean {
  if (params.connectionId) {
    return true
  }
  if (params.runtimeEnvironmentId) {
    // Every runtime environment is remote now; the local WSL host kind is gone.
    return true
  }
  // Only a runtime host is remote now; the `ssh:` variant is gone.
  const parsed = parseRoutableExecutionHostId(params.executionHostId)
  return parsed?.kind === 'runtime'
}

/** Intercept direct non-query transport writes (shortcuts, paste, drop, quick commands) outside `forwardPtyInput`. */
export function wrapRemoteDrivingWrites(
  transport: PtyTransport,
  isForwarded: () => boolean,
  onDirectDrivingWrite: () => void
): PtyTransport {
  const sendInput: PtyTransport['sendInput'] = (data, inputKind) => {
    if (inputKind !== 'query-reply' && !isForwarded()) {
      onDirectDrivingWrite()
    }
    return transport.sendInput(data, inputKind)
  }
  const sendInputAccepted = transport.sendInputAccepted
  return {
    ...transport,
    sendInput,
    ...(sendInputAccepted
      ? {
          sendInputAccepted: (data, inputKind, options) => {
            if (inputKind !== 'query-reply' && !isForwarded()) {
              onDirectDrivingWrite()
            }
            return sendInputAccepted.call(transport, data, inputKind, options)
          }
        }
      : {})
  }
}
