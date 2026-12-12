import type { DaemonEndpointIdentity } from '../daemon/protocol/daemon-hello-protocol'
import type { ProviderRelayCapability } from '../daemon/protocol/daemon-provider-relay-protocol'

const traced = new Set<string>()

/** The capability a relayed launch needs that this daemon doesn't advertise, if any. */
export function missingProviderRelayCapability(
  identity: DaemonEndpointIdentity | null,
  keep: boolean
): ProviderRelayCapability | null {
  if (!identity?.providerRelay) {
    return 'providerRelay'
  }
  return keep && !identity.providerRelayKeep ? 'providerRelayKeep' : null
}

/** Records once per daemon start and capability that its chats launch direct, and why. */
export function traceProviderRelayCapabilityFallback(
  identity: DaemonEndpointIdentity | null,
  capability: ProviderRelayCapability
): void {
  const key = `${identity?.launchNonce ?? ''}:${capability}`
  if (traced.has(key)) {
    return
  }
  traced.add(key)
  const daemonAppVersion = identity?.appVersion ?? 'unknown'
  console.warn(
    `[provider-relay] daemon from ${daemonAppVersion} lacks ${capability}; chats launch direct`
  )
}

/** Records once per reason that a chat launched direct although its daemon may relay; null. */
export function traceProviderRelayLaunchFallback(reason: string, detail?: unknown): null {
  if (traced.has(reason)) {
    return null
  }
  traced.add(reason)
  const message =
    detail instanceof Error ? detail.message : detail === undefined ? '' : String(detail)
  console.warn(`[provider-relay] chat launches direct: ${reason}${message ? ` (${message})` : ''}`)
  return null
}
