import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import type { SidebarHostOption } from '../../worktree-list/controls/sidebar-host-options'
import { canSelectAddRepoHost } from './add-repo-host-availability'

/**
 * The host Add project opens on: the host it was opened for, then the contextual host, then the
 * focused host, then this computer (or the paired web runtime).
 */
export function addRepoOpenTargetHostId({
  preferredHost,
  defaultHost,
  focusedHost,
  pairedWebRuntimeHost,
  selectableHosts,
  isWebClient
}: {
  preferredHost: SidebarHostOption | undefined
  defaultHost: SidebarHostOption | undefined
  focusedHost: SidebarHostOption | undefined
  pairedWebRuntimeHost: SidebarHostOption | undefined
  selectableHosts: readonly SidebarHostOption[]
  isWebClient: boolean
}): ExecutionHostId | null {
  // The host the dialog was opened for wins even before it settles; the dialog blocks until it does.
  if (preferredHost && selectableHosts.includes(preferredHost)) {
    return preferredHost.id
  }
  if (defaultHost && selectableHosts.includes(defaultHost) && canSelectAddRepoHost(defaultHost)) {
    return defaultHost.id
  }
  if (focusedHost && selectableHosts.includes(focusedHost) && canSelectAddRepoHost(focusedHost)) {
    return focusedHost.id
  }
  return pairedWebRuntimeHost?.id ?? (isWebClient ? null : LOCAL_EXECUTION_HOST_ID)
}
