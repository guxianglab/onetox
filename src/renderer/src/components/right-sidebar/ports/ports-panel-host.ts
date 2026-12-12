import { resolveOwner } from '@/lib/workspace/ownership/resolve-owner'
import type { WorktreeOperationRouteState } from '@/lib/workspace/ownership/worktree-operation-route'
import { hostRouteForAuthority, type HostRoute } from '@/runtime/rpc/targets/runtime-client-target'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  authorityKey,
  parseHostAuthorityKey,
  type HostAuthorityKey
} from '../../../../../shared/execution-host/host-authority'

/** Where the Ports panel looks for the active workspace's listeners. */
export type PortsPanelHost =
  /** No single owner; the panel says so instead of scanning some other host. */
  | { kind: 'unknown' }
  /** The machine this app runs on. */
  | { kind: 'endpoint'; target: RuntimeClientTarget }

/** The active workspace's owner as a stable string for store selectors; null when unknown. */
export function getPortsPanelOwnerKey(
  state: WorktreeOperationRouteState,
  workspaceId: string | null | undefined
): HostAuthorityKey | null {
  if (!workspaceId) {
    return null
  }
  // Focus cannot resolve workspace ownership because Active Server may name another host (#24067).
  const owner = resolveOwner(state, { workspaceId })
  return owner.kind === 'resolved' ? authorityKey(owner.owner) : null
}

/** Only this machine's ports are shown; anything else stays unknown. */
export function portsPanelHostForOwnerKey(key: HostAuthorityKey | null): PortsPanelHost {
  const authority = parseHostAuthorityKey(key)
  if (!authority || authority.at !== 'local') {
    return { kind: 'unknown' }
  }
  const route: HostRoute = hostRouteForAuthority(authority)
  return { kind: 'endpoint', target: route.target }
}
