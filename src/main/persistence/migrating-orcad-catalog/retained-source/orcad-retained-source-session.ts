import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

/**
 * All session host ids are visible: no source host hides behind a migration fence anymore, so
 * the ssh-partition filtering this read used to do is gone with SSH hosts.
 */
export function visibleSessionHostIds(
  _store: object,
  hostIds: readonly ExecutionHostId[],
  _getUserDataPath?: () => string
): ExecutionHostId[] {
  return [...hostIds]
}
