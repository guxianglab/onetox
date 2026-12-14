/** Host target for in-place local Linux orcad management without SSH or WSL. */
export type LocalOrcadHostTarget = {
  readonly kind: 'local'
  readonly id: string
  readonly label: string
}

/** Only id/label have the same meaning across host kinds. */
export type OrcadHostTarget = LocalOrcadHostTarget

export function isLocalOrcadHostTarget(target: OrcadHostTarget): target is LocalOrcadHostTarget {
  return 'kind' in target && target.kind === 'local'
}

export type OrcadHostTransport = {
  readonly cleanupTransport?: OrcadHostTransport
  getTarget(): OrcadHostTarget
  /** The same host with `signal` also cancelling every command; its cleanup transport stays uncancelled. */
  readonly withOperationSignal?: (signal: AbortSignal) => OrcadHostTransport
  /** POSIX transport whose every host command first runs the fence statement. */
  readonly withCommandFence?: (fence: string) => OrcadHostTransport
}

/** `keep-existing` applies the value only when the launching shell has none, so a user's own setting wins. */
export type OrcadLaunchEnvEntry = readonly [name: string, value: string, mode?: 'keep-existing']
