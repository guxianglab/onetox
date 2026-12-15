import type { OrcadDeploymentLink, RuntimeSshTunnelLink } from './runtime-environments'

/** Switch exhaustively on kind: ssh is reached through an SSH tunnel. */
export type RuntimeEnvironmentHost<T> =
  | { kind: 'network'; environment: T }
  | { kind: 'ssh'; environment: T }

export function classifyRuntimeEnvironmentHost<
  T extends {
    orcadDeployment?: OrcadDeploymentLink | null
    sshAccess?: RuntimeSshTunnelLink | null
  }
>(environment: T): RuntimeEnvironmentHost<T> {
  const deployment = environment.orcadDeployment
  if (!deployment) {
    return environment.sshAccess ? { kind: 'ssh', environment } : { kind: 'network', environment }
  }
  // Why undefined: SSH deployment links are persisted without their kind.
  return { kind: 'ssh', environment }
}
