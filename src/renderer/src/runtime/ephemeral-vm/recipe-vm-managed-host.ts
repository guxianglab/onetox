import type { ManagedOrcadEnvironmentSummary } from '../../../../shared/execution-host/managed-orcad-execution-host'

/** The hidden SSH target of the recipe VM whose managed server is `hostId`, or null. */
export function getRecipeVmSshTargetForHost(
  _environments: readonly ManagedOrcadEnvironmentSummary[],
  _hostId: string | null | undefined
): string | null {
  // This lookup matched only the runtime-owned `runtime-ssh-` spelling of a managed target,
  // and the `ssh:` execution-host variant is gone, so no recipe VM exposes one anymore.
  return null
}
