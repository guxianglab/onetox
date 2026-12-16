import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'

export const RUNTIME_FILE_MUTATION_UPDATE_REQUIRED =
  'Remote file changes require a newer OneTox client. Update the paired client and try again.'

export function assertRuntimeFileMutationExpectation(
  // #11163: use the resolved host; connectionId would collapse runtime/unresolved to local.
  executionHostId: ExecutionHostId,
  expectedExecutionHostId: string | undefined,
  // The SSH target fields remain in the RPC contract; no SSH targets exist anymore.
  _expectedSshTargetId: string | undefined,
  _expectedSshConnectionGeneration: number | undefined
): void {
  if (!expectedExecutionHostId) {
    throw new Error(RUNTIME_FILE_MUTATION_UPDATE_REQUIRED)
  }
  if (expectedExecutionHostId !== executionHostId) {
    throw new Error('Workspace host changed; refresh and try again')
  }
}

export type RuntimeFileMutationExpectation = {
  expectedExecutionHostId: ExecutionHostId
  expectedSshTargetId?: string
  expectedSshConnectionGeneration?: number
}

/** The expectation a server-originated write pins at its start, so a moved or reconnected host refuses the rest. */
export function captureRuntimeFileMutationExpectation(
  executionHostId: ExecutionHostId
): RuntimeFileMutationExpectation {
  return { expectedExecutionHostId: executionHostId }
}
