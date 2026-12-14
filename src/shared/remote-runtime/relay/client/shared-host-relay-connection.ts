// Enterprise hard-slim build: the relay dialer was removed; the credential type stays because the
// retained shared-host model names it. No connection code remains in this build.

export type SharedHostRelayCredential =
  | { kind: 'invite'; inviteToken: string }
  | { kind: 'resume'; token: string; version: number }
