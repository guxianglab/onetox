// Stored-row tolerance for the retired WSL hook relay: rows recorded while local WSL terminal
// panes existed stamp their transport provenance with a `wsl:` connection id.

/** WSL transport provenance only. These panes executed locally, so ownership checks treat the prefix as null, not a remote connection. */
export const WSL_HOOK_RELAY_CONNECTION_PREFIX = 'wsl:'

export function wslHookRelayConnectionId(distro: string): string {
  return `${WSL_HOOK_RELAY_CONNECTION_PREFIX}${distro}`
}

export function isWslHookRelayConnectionId(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(WSL_HOOK_RELAY_CONNECTION_PREFIX)
}

/** A hook row from this machine: unstamped, or the retired WSL relay, which only stamped transport provenance. */
export function isLocalHookConnectionId(value: string | null | undefined): boolean {
  return value === null || isWslHookRelayConnectionId(value)
}
