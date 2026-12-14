import { createReadStream } from 'node:fs'
import { decodeTranscriptStream } from '../../transcript-streaming/transcript-stream-lines'
import {
  isZstdTranscriptPath,
  zstdTranscriptStream
} from '../../transcript-streaming/transcript-zstd-decompression'

export const MAX_LEGACY_IMPORT_RECORD_BYTES = 16 * 1024 * 1024

function isZstdTruncationError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'Z_BUF_ERROR'
}

export async function readLegacyImportTranscript(
  input: {
    filePath: string
    signal?: AbortSignal
    salvageTrailingZstdError?: () => boolean
  },
  visit: (line: string, fallbackId: string, recordId?: string, selected?: boolean) => null
): Promise<{ consumedBytes: number; salvaged?: boolean }> {
  input.signal?.throwIfAborted()
  const streamOptions = input.signal ? { signal: input.signal } : undefined
  if (isZstdTranscriptPath(input.filePath)) {
    const raw = createReadStream(input.filePath, streamOptions)
    let rawError: unknown = null
    raw.once('error', (error) => {
      rawError = error
    })
    const stream = zstdTranscriptStream(raw)
    let decoderError: unknown = null
    stream.once('error', (error) => {
      decoderError = error
    })
    try {
      return await decodeTranscriptStream(
        stream,
        input.filePath,
        0,
        visit,
        true,
        MAX_LEGACY_IMPORT_RECORD_BYTES
      )
    } catch (error) {
      // Tolerate a truncated trailing zstd frame (Z_BUF_ERROR) once a valid header and record decoded;
      // mid-stream corruption, raw FS errors, aborts, and record-limit failures still propagate.
      if (
        rawError === null &&
        decoderError === error &&
        isZstdTruncationError(error) &&
        input.salvageTrailingZstdError?.()
      ) {
        return { consumedBytes: 0, salvaged: true }
      }
      throw error
    }
  }
  return decodeTranscriptStream(
    createReadStream(input.filePath, streamOptions),
    input.filePath,
    0,
    visit,
    true,
    MAX_LEGACY_IMPORT_RECORD_BYTES
  )
}
