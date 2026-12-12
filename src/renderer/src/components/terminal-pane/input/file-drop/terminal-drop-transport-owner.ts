import { parseExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { PtyTransport } from '../../pty-transport/pty-transport-types'

export function captureTerminalDropTransportOwner(
  transport: Pick<PtyTransport, 'getExecutionHostId' | 'getRuntimeEnvironmentId'>
) {
  const host = parseExecutionHostId(transport.getExecutionHostId?.())
  if (!host) {
    return null
  }
  const runtimeEnvironmentId =
    transport.getRuntimeEnvironmentId?.() ?? (host.kind === 'runtime' ? host.environmentId : null)
  const assertCurrent = (): void => {
    if (
      transport.getExecutionHostId?.() !== host.id ||
      (transport.getRuntimeEnvironmentId?.() ??
        (host.kind === 'runtime' ? host.environmentId : null)) !== runtimeEnvironmentId
    ) {
      throw new Error('Terminal upload host changed; retry the drop.')
    }
  }
  return {
    executionHostId: host.id,
    runtimeEnvironmentId,
    connectionId: null,
    assertCurrent,
    expectedExecutionHostId: 'local' as const
  }
}
