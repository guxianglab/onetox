import { useMemo } from 'react'
import { useAppStore } from '@/store/index'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import type { AddRepoDialogEntryRequest } from './add-repo-dialog-types'
import { addRepoDialogPreferredHostId } from './add-repo-dialog-preferred-host'

function isExecutionHostId(value: unknown): value is ExecutionHostId {
  return typeof value === 'string' && parseExecutionHostId(value) !== null
}

function readModalEntryRequest(value: unknown): AddRepoDialogEntryRequest | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const record: Record<string, unknown> = { ...value }
  if (typeof record.id !== 'number') {
    return null
  }
  if (
    (record.kind === 'clone' || record.kind === 'create' || record.kind === 'browse-runtime') &&
    (record.hostId === null || isExecutionHostId(record.hostId))
  ) {
    return record.kind === 'clone' && typeof record.cloneUrl === 'string'
      ? { id: record.id, kind: record.kind, hostId: record.hostId, cloneUrl: record.cloneUrl }
      : { id: record.id, kind: record.kind, hostId: record.hostId }
  }
  if (!isExecutionHostId(record.hostId)) {
    return null
  }
  if (
    record.kind === 'picked-local-paths' &&
    Array.isArray(record.paths) &&
    record.paths.every((entry): entry is string => typeof entry === 'string')
  ) {
    return { id: record.id, kind: 'picked-local-paths', hostId: record.hostId, paths: record.paths }
  }
  return null
}

/** Paths and direct-entry requests the dialog was opened with. */
export function useAddRepoDialogModalPaths(
  hosted: boolean,
  hostedEntryRequest?: AddRepoDialogEntryRequest | null
): {
  droppedLocalPath: string
  pickedLocalPaths: readonly string[] | null
  preferredHostId: ExecutionHostId | null
  entryRequest: AddRepoDialogEntryRequest | null
} {
  const droppedLocalPath = useAppStore((s) =>
    !hosted && typeof s.modalData.droppedLocalPath === 'string' ? s.modalData.droppedLocalPath : ''
  )
  const storeEntryRequestData = useAppStore((s) => (hosted ? undefined : s.modalData.entryRequest))
  const entryRequest = useMemo(
    () => (hosted ? (hostedEntryRequest ?? null) : readModalEntryRequest(storeEntryRequestData)),
    [hosted, hostedEntryRequest, storeEntryRequestData]
  )
  const pickedLocalPaths = entryRequest?.kind === 'picked-local-paths' ? entryRequest.paths : null
  return {
    droppedLocalPath,
    pickedLocalPaths,
    preferredHostId: addRepoDialogPreferredHostId({
      entryRequest,
      droppedLocalPath
    }),
    entryRequest
  }
}
