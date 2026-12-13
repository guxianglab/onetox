// Enterprise hard-slim build: the relay dialer was removed; these types stay because the
// retained shared-host model (shared/bots/shared-bot-hosts.ts and its consumers) names them.
// `unpaired`: no usable offer or resume credential yet.

export type SharedHostLink = 'live' | 'connecting' | 'offline' | 'unpaired'

/** What a link reads and keeps of its device's entry for the share. */

export type SharedHostLinkEntry = {
  // The host's latest offer: its key and this device's id there, and a relay invite while unexpired.
  offer?: {
    relay: { cellUrl: string; relayHostId: string; inviteToken: string; inviteExpiresAt: number }
    hostPublicKeyB64: string
    deviceId: string
  }
  // The offer's invite the relay refused (spent or expired early): never dialed again.
  refusedInvite?: string
  // Minted and persisted before install, so a lost reply retries the same request.
  pendingResume?: { token: string; hash: string; reqId: string }
  resume?: {
    token: string
    hash: string
    version: number
    // Where the host's relay is now: it can move cells after the invite.
    relay: { cellUrl: string; relayHostId: string }
  }
}
