import {
  authorityKey,
  type HostAuthority
} from '../../../../../shared/execution-host/host-authority'
import { getRuntimeEnvironmentConnectionGeneration } from '@/store/slices/runtime-status/runtime-status-connection-generation'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import {
  resolveWorktreeOperationRoute,
  type WorktreeOperationRoute
} from './worktree-operation-route'

type OperationRouteState = Parameters<typeof resolveWorktreeOperationRoute>[0]

export type WorktreeOperationGenerationGuard = {
  assertCurrent: () => WorktreeOperationRoute
}

export type WorktreeOperationGenerationSnapshot = {
  route: WorktreeOperationRoute
  authority?: HostAuthority
  runtimeConnectionGeneration: number | null
  runtimePairingRevision: number | undefined
}

export function captureWorktreeOperationGenerationSnapshot(
  expectedRoute: WorktreeOperationRoute,
  authority?: HostAuthority
): WorktreeOperationGenerationSnapshot {
  const environmentId = expectedRoute.runtimeEnvironmentId
  return {
    route: expectedRoute,
    ...(authority ? { authority: { endpoint: { ...authority.endpoint }, at: authority.at } } : {}),
    runtimeConnectionGeneration: environmentId
      ? getRuntimeEnvironmentConnectionGeneration(environmentId)
      : null,
    runtimePairingRevision: environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
  }
}

export function assertWorktreeOperationGenerationSnapshotCurrent(
  getState: () => OperationRouteState,
  worktreeId: string,
  snapshot: WorktreeOperationGenerationSnapshot,
  createError: () => Error,
  resolveCurrentRoute?: () => WorktreeOperationRoute | null,
  resolveCurrentAuthority?: () => HostAuthority | undefined
): WorktreeOperationRoute {
  const environmentId = snapshot.route.runtimeEnvironmentId
  const currentRoute = resolveCurrentRoute
    ? resolveCurrentRoute()
    : resolveWorktreeOperationRoute(getState(), worktreeId)
  const currentAuthority = snapshot.authority ? resolveCurrentAuthority?.() : undefined
  if (
    JSON.stringify(currentRoute) !== JSON.stringify(snapshot.route) ||
    (snapshot.authority &&
      (!currentAuthority || authorityKey(currentAuthority) !== authorityKey(snapshot.authority))) ||
    (environmentId &&
      getRuntimeEnvironmentConnectionGeneration(environmentId) !==
        snapshot.runtimeConnectionGeneration) ||
    (environmentId &&
      getRuntimeEnvironmentRevision(environmentId) !== snapshot.runtimePairingRevision)
  ) {
    throw createError()
  }
  return snapshot.route
}

export function captureWorktreeOperationGenerationGuard(
  getState: () => OperationRouteState,
  worktreeId: string,
  expectedRoute: WorktreeOperationRoute,
  createError: () => Error,
  resolveCurrentRoute?: () => WorktreeOperationRoute | null
): WorktreeOperationGenerationGuard {
  const snapshot = captureWorktreeOperationGenerationSnapshot(expectedRoute)

  return {
    assertCurrent: () =>
      assertWorktreeOperationGenerationSnapshotCurrent(
        getState,
        worktreeId,
        snapshot,
        createError,
        resolveCurrentRoute
      )
  }
}
