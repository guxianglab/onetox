import type { ExecutionHostKind } from '../../../../../shared/execution-host/execution-host'
import type { ExecutionHostHealth } from '../../../../../shared/execution-host/execution-host-health'
import type { RuntimeCompatVerdict } from '../../../../../shared/remote-runtime/protocol/protocol-compat'
import type { RuntimeHostBlockedReason } from '../../../../../shared/remote-runtime/host-status/runtime-host-status'

// Host scoping belongs to the scope strip; this menu manages lifecycle and section collapse.
export type HostHeaderMenuAction =
  | 'runtime-repair'
  | 'rename'
  | 'manage'
  | 'runtime-check-connection'
  | 'remove'

export type HostHeaderMenuModel = {
  actions: HostHeaderMenuAction[]
  blocked: {
    reason: 'client-too-old' | 'server-too-old'
  } | null
}

export type HostHeaderMenuInput = {
  kind: ExecutionHostKind
  health: ExecutionHostHealth
  compatibility?: RuntimeCompatVerdict
  blockedReason?: RuntimeHostBlockedReason
  /** False for a server OneTox pairs itself (over SSH), whose repair is Connect, not an access link. */
  repairableWithAccessLink?: boolean
}

export function buildHostHeaderMenuModel(input: HostHeaderMenuInput): HostHeaderMenuModel {
  const actions: HostHeaderMenuAction[] = []
  // Why first: a revoked pairing is the one fix the user came to the menu for.
  if (
    input.kind === 'runtime' &&
    input.health === 'blocked' &&
    input.blockedReason === 'access-revoked' &&
    input.repairableWithAccessLink !== false
  ) {
    actions.push('runtime-repair')
  }
  actions.push('rename')

  if (input.kind === 'runtime') {
    actions.push('runtime-check-connection')
  }

  actions.push('manage')

  if (input.kind === 'runtime') {
    actions.push('remove')
  }

  const blocked =
    input.health === 'blocked' &&
    input.blockedReason !== 'access-revoked' &&
    input.blockedReason !== 'server-replaced' &&
    input.compatibility?.kind === 'blocked'
      ? { reason: input.compatibility.reason }
      : null

  return { actions, blocked }
}
