import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { RuntimeStatus } from '../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import type { WindowsTerminalCapabilities } from './windows-terminal-capabilities'

// WSL hosts are gone; the capability shape keeps its fields until the shared type sheds them.
const NO_WSL = { wslAvailable: false, wslDistros: [] as string[] }

export async function readWindowsTerminalCapabilities(
  target: RuntimeClientTarget,
  sshConnectionId?: string | null
): Promise<WindowsTerminalCapabilities> {
  if (sshConnectionId) {
    const remoteCapabilityPromise =
      target.kind === 'environment'
        ? callRuntimeRpc<Omit<WindowsTerminalCapabilities, 'isLoading'>>(
            target,
            'preflight.detectRemoteWindowsTerminalCapabilities',
            { connectionId: sshConnectionId },
            { timeoutMs: 15_000 }
          )
        : window.api.preflight.detectRemoteWindowsTerminalCapabilities({
            connectionId: sshConnectionId
          })
    return remoteCapabilityPromise
      .then((capabilities) => ({
        ...capabilities,
        wslDistros: capabilities.wslDistros ?? [],
        isLoading: false
      }))
      .catch(() => ({
        ...NO_WSL,
        pwshAvailable: false,
        gitBashAvailable: false,
        hostPlatform: null,
        isLoading: false
      }))
  }

  if (target.kind === 'local') {
    const [pwshAvailable, gitBashAvailable, runtimeStatus] = await Promise.all([
      window.api.pwsh.isAvailable().catch(() => false),
      window.api.gitBash.isAvailable().catch(() => false),
      window.api.runtime.getStatus().catch(() => null)
    ])
    return {
      ...NO_WSL,
      pwshAvailable,
      gitBashAvailable,
      hostPlatform: runtimeStatus?.hostPlatform ?? null,
      isLoading: false
    }
  }

  const [pwshAvailable, gitBashAvailable, hostPlatform] = await Promise.all([
    callRuntimeRpc<boolean>(target, 'host.pwsh.isAvailable', undefined, {
      timeoutMs: 15_000
    }).catch(() => false),
    callRuntimeRpc<boolean>(target, 'host.gitBash.isAvailable', undefined, {
      timeoutMs: 15_000
    }).catch(() => false),
    callRuntimeRpc<RuntimeStatus>(target, 'status.get', undefined, { timeoutMs: 15_000 })
      .then((status) => status.hostPlatform ?? null)
      .catch(() => null)
  ])
  return {
    ...NO_WSL,
    pwshAvailable,
    gitBashAvailable,
    hostPlatform,
    isLoading: false
  }
}
