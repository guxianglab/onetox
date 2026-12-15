import {
  readNodeFileSyncWithinLimit,
  type BoundedNodeFileRead
} from '../../file-content/node-bounded-file-reader'
import { hardenExistingSecureFile } from '../../secure-storage/secure-file'

let observation: Map<string, BoundedNodeFileRead | null> | undefined

/** Only commands admitted before this observation may share its bytes. */
export function withEnvironmentStoreObservation<T>(read: () => T): T {
  const previous = observation
  observation = new Map()
  try {
    return read()
  } finally {
    observation = previous
  }
}

export function invalidateEnvironmentStoreObservation(path?: string): void {
  if (path === undefined) {
    observation?.clear()
  } else {
    observation?.delete(path)
  }
}

export function readEnvironmentRegistryFile(
  path: string,
  maxBytes: number
): BoundedNodeFileRead | null {
  if (observation?.has(path)) {
    return observation.get(path) ?? null
  }
  const read = readHardenedEnvironmentRegistryFile(path, maxBytes)
  observation?.set(path, read)
  return read
}

function readHardenedEnvironmentRegistryFile(
  path: string,
  maxBytes: number
): BoundedNodeFileRead | null {
  let read: BoundedNodeFileRead | null
  try {
    read = readPresentEnvironmentRegistryFile(path, maxBytes)
  } catch {
    hardenExistingSecureFile(path)
    return readPresentEnvironmentRegistryFile(path, maxBytes)
  }
  if (read) {
    hardenExistingSecureFile(path)
  }
  return read
}

function readPresentEnvironmentRegistryFile(
  path: string,
  maxBytes: number
): BoundedNodeFileRead | null {
  try {
    return readNodeFileSyncWithinLimit(path, maxBytes)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}
