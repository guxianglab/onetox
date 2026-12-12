import { parseExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { lastVerifiedRuntimeStatus } from '../../../../../../shared/remote-runtime/host-status/runtime-host-status'
import {
  runtimeHostStatusEntry,
  type RuntimeStatuses
} from '@/store/slices/runtime-status/views/runtime-status-owner'
import type { PtyTransport } from '../pty-transport-types'

/** Last-verified OS of a paired server, kept across outages. */
export function runtimeHostPlatform(
  statuses: RuntimeStatuses,
  runtimeEnvironmentId: string
): NodeJS.Platform | null {
  return (
    lastVerifiedRuntimeStatus(runtimeHostStatusEntry(statuses, runtimeEnvironmentId))
      ?.hostPlatform ?? null
  )
}

export type PaneOwnerTransport = Partial<
  Pick<PtyTransport, 'getRuntimeEnvironmentId' | 'getExecutionHostId' | 'onExecutionHostChange'>
> | null

export type RemotePtyOwnerMachine = { kind: 'runtime'; environmentId: string }

/**
 * The remote machine whose process owns the pane's PTY, or null when none can be named: a paired
 * server's transport names the environment the terminal runs in. A transport that cannot name its
 * host yet falls back to the pane's own owner.
 */
export function resolveRemotePtyOwnerMachine(
  owner: { executionHostId: string; runtimeEnvironmentId: string | null },
  transport: PaneOwnerTransport = null
): RemotePtyOwnerMachine | null {
  const transportEnvironmentId = transport?.getRuntimeEnvironmentId?.() ?? null
  if (transportEnvironmentId) {
    return { kind: 'runtime', environmentId: transportEnvironmentId }
  }
  const host = parseExecutionHostId(owner.executionHostId)
  return host?.kind === 'runtime' ? { kind: 'runtime', environmentId: host.environmentId } : null
}

/** OS of a remote PTY owner, or null until its server status reports it. */
export function remotePtyOwnerMachinePlatform(
  statuses: RuntimeStatuses,
  machine: RemotePtyOwnerMachine
): NodeJS.Platform | null {
  return runtimeHostPlatform(statuses, machine.environmentId)
}
