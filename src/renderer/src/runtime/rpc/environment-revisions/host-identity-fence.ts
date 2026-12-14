import type { HostRoute } from '../targets/runtime-client-target'
import {
  getRuntimeEnvironmentRevision,
  resolveContinuedRuntimeEnvironmentRevision
} from './runtime-environment-revision'
import { getRuntimeEnvironmentConnectionGeneration } from '../../../store/slices/runtime-status/runtime-status-connection-generation'

/** Fence by pairing/runtime incarnation, not unrelated catalog churn. */
export type HostIdentityFence = {
  route: HostRoute
  pairingRevision: number | undefined
  runtimeConnectionGeneration: number | null
}

export function captureHostIdentityFence(route: HostRoute): HostIdentityFence {
  const environmentId = route.target.kind === 'environment' ? route.target.environmentId : null
  return {
    route,
    pairingRevision: environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined,
    runtimeConnectionGeneration: environmentId
      ? getRuntimeEnvironmentConnectionGeneration(environmentId)
      : null
  }
}

/** The same machine, across reconnects: only a re-pair to a different machine changes it. */
export function isHostIdentityContinued(fence: HostIdentityFence): boolean {
  const { route } = fence
  if (route.target.kind !== 'environment') {
    return true
  }
  const { environmentId } = route.target
  // Why continuity: a re-pair proven to be the same machine keeps the identity.
  return (
    resolveContinuedRuntimeEnvironmentRevision(environmentId, fence.pairingRevision) ===
    getRuntimeEnvironmentRevision(environmentId)
  )
}

export function isHostIdentityFenceCurrent(fence: HostIdentityFence): boolean {
  const { route } = fence
  return (
    isHostIdentityContinued(fence) &&
    (route.target.kind !== 'environment' ||
      getRuntimeEnvironmentConnectionGeneration(route.target.environmentId) ===
        fence.runtimeConnectionGeneration)
  )
}
