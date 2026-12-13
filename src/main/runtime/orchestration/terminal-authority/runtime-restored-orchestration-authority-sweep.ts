import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import {
  LOCAL_EXECUTION_HOST_ID,
  UNRESOLVED_OWNER_HOST_ID
} from '../../../../shared/execution-host/execution-host'
import type { RestoredOrchestrationAuthorityReceipt } from './orchestration-compatibility-authority'

/** Retire only from completed provider absence proofs; failed listings cannot revoke handles the relay may still reach. */
export function retireOrchestrationAuthorityAbsentFromInventory(
  receiptsByPtyId: Map<string, RestoredOrchestrationAuthorityReceipt>,
  {
    queriedHostIds,
    allLivePtyIds,
    connectionId
  }: {
    queriedHostIds: ReadonlySet<ExecutionHostId>
    allLivePtyIds: ReadonlySet<string>
    connectionId?: string | null
  }
): void {
  for (const [ptyId, receipt] of receiptsByPtyId) {
    // The removed `ssh:` receipt scope maps to the unserved sentinel, which no queried host names,
    // so its receipts are kept rather than retired on a local inventory they never belonged to.
    const receiptHostId =
      receipt.hostScope.kind === 'ssh' ? UNRESOLVED_OWNER_HOST_ID : LOCAL_EXECUTION_HOST_ID
    const inScope =
      queriedHostIds.has(receiptHostId) &&
      (connectionId === undefined ||
        (connectionId === null && receipt.hostScope.kind !== 'ssh') ||
        (typeof connectionId === 'string' &&
          receipt.hostScope.kind === 'ssh' &&
          receipt.hostScope.targetId === connectionId))
    if (inScope && !allLivePtyIds.has(ptyId)) {
      receiptsByPtyId.delete(ptyId)
    }
  }
}
