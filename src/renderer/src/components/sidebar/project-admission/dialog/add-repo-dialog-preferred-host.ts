import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import type { AddRepoDialogEntryRequest } from './add-repo-dialog-types'

/** The host the dialog opens for; a dropped folder pins this computer over any default. */
export function addRepoDialogPreferredHostId({
  entryRequest,
  droppedLocalPath
}: {
  entryRequest: AddRepoDialogEntryRequest | null
  droppedLocalPath: string
}): ExecutionHostId | null {
  return entryRequest?.hostId ?? (droppedLocalPath ? LOCAL_EXECUTION_HOST_ID : null)
}
