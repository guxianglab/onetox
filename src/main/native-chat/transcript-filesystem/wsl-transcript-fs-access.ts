import { createReadStream, type Dirent, type Stats } from 'node:fs'
import { access, open, readdir, stat, type FileHandle } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { StringDecoder } from 'node:string_decoder'
import * as abort from '../../../shared/concurrency/abort-signal-reason'
import {
  readSshTranscript,
  statSshTranscript,
  type SshTranscriptHandle
} from './ssh-transcript-fs-access'
import { parseSshTranscriptPath } from './ssh-transcript-path'

// Deadline each chunk so healthy large files do not fail a whole-file timeout.
export const WSL_TRANSCRIPT_READ_CHUNK_BYTES = 1024 * 1024

/** Surviving call sites still pass an exact/scan priority; no gate orders them any more. */
export type WslTranscriptFsTaskPriority = 'exact' | 'scan'

export type TranscriptFileHandle = FileHandle | SshTranscriptHandle
export type TranscriptFileStats = Pick<Stats, 'size' | 'mtimeMs' | 'ctimeMs' | 'dev' | 'ino'>

function isSshTranscriptHandle(handle: TranscriptFileHandle): handle is SshTranscriptHandle {
  return 'sshTranscript' in handle
}

export function wslGatedAccess(
  path: string,
  _priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Promise<boolean> {
  abort.throwIfSignalAborted(signal)
  return abort.waitForPromiseWithSignal(
    access(path).then(() => true),
    signal
  )
}

export function wslGatedStat(
  path: string,
  _priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Promise<Stats> {
  abort.throwIfSignalAborted(signal)
  return abort.waitForPromiseWithSignal(stat(path), signal)
}

export function wslGatedReaddir(
  path: string,
  _priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Promise<Dirent[]> {
  abort.throwIfSignalAborted(signal)
  return abort.waitForPromiseWithSignal(readdir(path, { withFileTypes: true }), signal)
}

export function transcriptFileStat(
  path: string,
  priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Promise<TranscriptFileStats> {
  const ssh = parseSshTranscriptPath(path)
  return ssh
    ? abort.waitForPromiseWithSignal(statSshTranscript(ssh), signal)
    : wslGatedStat(path, priority, signal)
}

// Do not coalesce opens: joiners would share one handle and both close it.
export function openTranscriptFile(
  path: string,
  _priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Promise<TranscriptFileHandle> {
  const ssh = parseSshTranscriptPath(path)
  if (ssh) {
    return Promise.resolve({ sshTranscript: ssh })
  }
  abort.throwIfSignalAborted(signal)
  const pending = open(path, 'r')
  return abort.waitForPromiseWithSignal(pending, signal).catch((error: unknown) => {
    void pending
      .then(
        (handle) => handle.close(),
        () => undefined
      )
      .catch(() => undefined)
    throw error
  })
}

/** Never coalesce caller-buffer reads: a joiner's allocUnsafe buffer would remain
 * uninitialized while receiving another caller's result. */
export function readTranscriptFile(
  handle: TranscriptFileHandle,
  _path: string,
  buffer: Buffer,
  offset: number,
  length: number,
  position: number,
  _priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Promise<{ bytesRead: number; buffer: Buffer }> {
  if (isSshTranscriptHandle(handle)) {
    return abort.waitForPromiseWithSignal(readSshTranscript(handle), signal)
  }
  return abort.waitForPromiseWithSignal(handle.read(buffer, offset, length, position), signal)
}

/** An aborted close wait must not replace the read's own outcome or fail stream teardown. */
function closeTranscriptHandleWithSignal(
  handle: TranscriptFileHandle,
  path: string,
  signal?: AbortSignal
): Promise<void> {
  return abort
    .waitForPromiseWithSignal(closeTranscriptHandle(handle, path), signal)
    .catch((error: unknown) => (signal?.aborted ? undefined : Promise.reject(error)))
}

export function closeTranscriptHandle(handle: TranscriptFileHandle, _path: string): Promise<void> {
  if (isSshTranscriptHandle(handle)) {
    return Promise.resolve()
  }
  return handle.close()
}

/** Admit open/read separately so a stalled mount fails at the blocking syscall. */
export async function readTranscriptSlice(
  path: string,
  position: number,
  length: number,
  priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Promise<Buffer> {
  const handle = await openTranscriptFile(path, priority, signal)
  try {
    const buffer = Buffer.allocUnsafe(length)
    const { bytesRead } = await readTranscriptFile(
      handle,
      path,
      buffer,
      0,
      length,
      position,
      priority,
      signal
    )
    return buffer.subarray(0, bytesRead)
  } finally {
    await closeTranscriptHandleWithSignal(handle, path, signal)
  }
}

export type TranscriptReadStreamOptions = {
  start?: number
  end?: number
  /** Without encoding, decode Buffer chunks incrementally; boundaries may split multibyte codepoints. */
  encoding?: BufferEncoding
}

async function* gatedChunks(
  path: string,
  options: TranscriptReadStreamOptions,
  priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): AsyncGenerator<Buffer | string> {
  const handle = await openTranscriptFile(path, priority, signal)
  // Decode across chunk boundaries to avoid replacement characters on split codepoints.
  const decoder = options.encoding ? new StringDecoder(options.encoding) : null
  try {
    let position = options.start ?? 0
    for (;;) {
      const length =
        options.end === undefined
          ? WSL_TRANSCRIPT_READ_CHUNK_BYTES
          : Math.min(WSL_TRANSCRIPT_READ_CHUNK_BYTES, options.end - position + 1)
      if (length <= 0) {
        break
      }
      const buffer = Buffer.allocUnsafe(length)
      const { bytesRead } = await readTranscriptFile(
        handle,
        path,
        buffer,
        0,
        length,
        position,
        priority,
        signal
      )
      if (bytesRead <= 0) {
        break
      }
      position += bytesRead
      const chunk = buffer.subarray(0, bytesRead)
      if (!decoder) {
        yield chunk
        continue
      }
      const decoded = decoder.write(chunk)
      if (decoded) {
        yield decoded
      }
    }
    const trailing = decoder?.end()
    if (trailing) {
      yield trailing
    }
  } finally {
    // Readable.destroy calls generator return, closing handles even after aborted head reads.
    await closeTranscriptHandleWithSignal(handle, path, signal)
  }
}

/** Remote transcript paths stream through bounded chunk reads; local paths use one native stream. */
export function openTranscriptReadStream(
  path: string,
  options: TranscriptReadStreamOptions,
  priority: WslTranscriptFsTaskPriority,
  signal?: AbortSignal
): Readable {
  if (!parseSshTranscriptPath(path)) {
    return createReadStream(path, { ...options, signal })
  }
  return Readable.from(gatedChunks(path, options, priority, signal))
}
