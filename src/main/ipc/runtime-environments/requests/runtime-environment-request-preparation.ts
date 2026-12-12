import type * as Rpc from '../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { KnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { runtimeEnvironmentRevisionFailure } from './runtime-environment-revision-guard'
import { resolveEnvironment } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'

type Expected = { pairingRevision: number | undefined; runtimeId: undefined }

/** Call hints retained for callers; the managed tunnel they fed is gone. */
export type ManagedRuntimeCallPreparation = Record<string, unknown> | undefined

/**
 * Holds the request to its caller's pairing fence against the saved environment record. The
 * managed tunnel that could wake and re-pair a server mid-request is gone, so one fence check
 * against the record suffices.
 */
export async function prepareFencedRuntimeRequest(
  userDataPath: string,
  environmentId: string,
  method: string,
  _preparation: ManagedRuntimeCallPreparation,
  expected: { pairingRevision: number | undefined; runtimeId: string | undefined },
  signal?: AbortSignal
): Promise<
  | { failure: Rpc.RuntimeRpcResponse<never> }
  | { failure: null; environment: KnownRuntimeEnvironment; expected: Expected }
> {
  void signal
  const stale = runtimeEnvironmentRevisionFailure(
    await resolveEnvironment(userDataPath, environmentId),
    expected.pairingRevision,
    method,
    expected.runtimeId
  )
  if (stale) {
    return { failure: stale }
  }
  return {
    failure: null,
    environment: await resolveEnvironment(userDataPath, environmentId),
    expected: { pairingRevision: expected.pairingRevision, runtimeId: undefined }
  }
}
