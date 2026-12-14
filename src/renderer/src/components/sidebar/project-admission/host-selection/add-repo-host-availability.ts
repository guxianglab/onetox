import type { SidebarHostOption } from '../../worktree-list/controls/sidebar-host-options'

// Projects belong to managed-server rows; only healthy selectable rows can host one.
export function canSelectAddRepoHost(host: Pick<SidebarHostOption, 'health' | 'kind'>): boolean {
  return host.health === 'local' || host.health === 'available'
}

// WSL starts only on explicit connect.
export function canConnectAddRepoHost(
  host: Pick<SidebarHostOption, 'health' | 'kind' | 'wslDistro' | 'wslUnavailable'>
): boolean {
  return (
    host.wslDistro !== undefined &&
    !host.wslUnavailable &&
    (host.health === 'disconnected' || host.health === 'error' || host.health === 'connecting')
  )
}
