import type { SharedControlSocketCloseRecord } from '../../../../shared/remote-runtime/control/remote-runtime-shared-control-types'

/** Log one closed control socket, so a support bundle shows why a host reconnected. */
export function traceSharedControlSocketClose(
  environmentId: string,
  record: SharedControlSocketCloseRecord
): void {
  console.info('[runtime-environments] shared control socket closed', {
    environmentId,
    ...record
  })
}
