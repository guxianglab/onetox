import { open, stat } from 'node:fs/promises'
import { WORKSPACE_CLEANUP_RULE_GRACE_MS } from '../../../../shared/workspace-cleanup/workspace-cleanup-evaluation'
import { isSafeCleanupPath } from './folder-presence'
import { goneFolderKey, goneFolderOf } from './gone-folder-identity'

const CHUNK_BYTES = 256 * 1024
const MAX_SCAN_BYTES = 16 * 1024 * 1024
const NEWLINE = 0x0a

/** The record's own top-level cwd; tool arguments nested inside can carry other folders. */
function topLevelCwd(line: Buffer): string | null {
  if (!line.includes('"cwd"')) {
    return null
  }
  try {
    const record: unknown = JSON.parse(line.toString('utf8'))
    const cwd = typeof record === 'object' && record !== null && 'cwd' in record ? record.cwd : null
    return typeof cwd === 'string' ? cwd : null
  } catch {
    return null
  }
}

/** The last cwd a JSONL transcript recorded, reading whole records back from its end. */
export async function readLastRecordedCwd(
  filePath: string,
  recordCwd: (line: Buffer) => string | null = topLevelCwd
): Promise<string | null> {
  const handle = await open(filePath, 'r')
  try {
    const { size } = await handle.stat()
    // Pieces of the record that straddles chunk boundaries, oldest first; joined once it is whole.
    let pieces: Buffer[] = []
    for (let end = size; end > 0 && size - end < MAX_SCAN_BYTES; end -= CHUNK_BYTES) {
      const start = Math.max(0, end - CHUNK_BYTES)
      const chunk = Buffer.alloc(end - start)
      await handle.read(chunk, 0, chunk.length, start)
      // Long API blobs carry no cwd, so keep reading back until a record with one appears.
      let lineEnd = chunk.length
      for (let index = chunk.length - 1; index >= 0; index -= 1) {
        if (chunk[index] !== NEWLINE) {
          continue
        }
        const head = chunk.subarray(index + 1, lineEnd)
        const cwd = recordCwd(pieces.length > 0 ? Buffer.concat([head, ...pieces]) : head)
        if (cwd !== null) {
          return cwd
        }
        pieces = []
        lineEnd = index
      }
      pieces.unshift(chunk.subarray(0, lineEnd))
      if (start === 0) {
        return recordCwd(Buffer.concat(pieces))
      }
    }
    return null
  } finally {
    await handle.close()
  }
}

export type IdleInGoneFolderVerdict = 'eligible' | 'idleGrace' | 'resumedElsewhere' | 'unreadable'

/**
 * Re-read right before deletion: still idle, and not resumed elsewhere since. OneTox resumes a chat
 * whose folder is gone at a live workspace's root (#17745), and the transcript keeps its first cwd.
 */
export async function checkStillIdleInGoneFolder(
  filePath: string,
  folderKey: string,
  now: number,
  readLastCwd: (filePath: string) => Promise<string | null> = readLastRecordedCwd
): Promise<IdleInGoneFolderVerdict> {
  // Rechecked at deletion time: the file may have changed since the sweep listed it.
  if (!isSafeCleanupPath(filePath)) {
    return 'unreadable'
  }
  try {
    if (now - (await stat(filePath)).mtimeMs < WORKSPACE_CLEANUP_RULE_GRACE_MS) {
      return 'idleGrace'
    }
    // No recorded location is no proof the chat stayed: keep it.
    const lastCwd = await readLastCwd(filePath)
    if (lastCwd === null || !isSafeCleanupPath(lastCwd)) {
      return 'unreadable'
    }
    const lastFolder = await goneFolderOf(lastCwd)
    return lastFolder !== null && goneFolderKey(lastFolder) === folderKey
      ? 'eligible'
      : 'resumedElsewhere'
  } catch {
    return 'unreadable'
  }
}

export async function isStillIdleInGoneFolder(
  filePath: string,
  folderKey: string,
  now: number,
  readLastCwd: (filePath: string) => Promise<string | null> = readLastRecordedCwd
): Promise<boolean> {
  return (await checkStillIdleInGoneFolder(filePath, folderKey, now, readLastCwd)) === 'eligible'
}
