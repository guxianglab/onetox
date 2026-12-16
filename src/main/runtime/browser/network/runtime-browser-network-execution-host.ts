import type { BrowserNetworkExecutionHost } from '../../../../shared/browser/client-hosting/browser-network-execution-host'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { ProjectExecutionRuntimeResolution } from '../../../../shared/execution-host/project-execution-runtime'
import type { SshConnectionState } from '../../../../shared/remote-runtime/ssh/ssh-types'

type RuntimeBrowserNetworkExecutionHostInput = {
  runtimeId: string
  runtimeRevision: number
  executionHostId: ExecutionHostId
  projectRuntime?: ProjectExecutionRuntimeResolution
  sshState?: SshConnectionState
}

export function resolveRuntimeBrowserNetworkExecutionHost(
  input: RuntimeBrowserNetworkExecutionHostInput
): BrowserNetworkExecutionHost {
  const host = parseExecutionHostId(input.executionHostId)
  if (host?.kind === 'local') {
    return {
      kind: 'native',
      runtimeId: input.runtimeId,
      revision: input.runtimeRevision
    }
  }
  throw new Error('browser_tunnel_execution_host_unavailable')
}
