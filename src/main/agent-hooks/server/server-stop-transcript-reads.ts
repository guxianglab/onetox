import {
  readLastAssistantFromTranscriptAsync,
  type AssistantTranscriptFormat
} from '../../../shared/agent-hook-listener/transcript-reader'
import { ASSISTANT_MESSAGE_RETRY_ATTEMPTS, ASSISTANT_MESSAGE_RETRY_MS } from './server-constants'

/** What one Stop's transcript reads found: the reply text it came without. */
export type StopTranscriptFind = { text?: string }

/** One transcript read: undefined while it has not found what it reads, then what to publish. */
export type StopTranscriptRead = {
  readonly scan: (
    keepReading: () => boolean,
    scannedSize: number | undefined,
    onError: () => void
  ) => Promise<StopTranscriptFind | undefined>
  readonly retryDelayMs: (attempt: number) => number | undefined
}

const REPLY_RETRY_ATTEMPTS: Record<AssistantTranscriptFormat, number> = {
  shared: ASSISTANT_MESSAGE_RETRY_ATTEMPTS
}

export const replyRead = (
  transcriptPath: string,
  format: AssistantTranscriptFormat
): StopTranscriptRead => ({
  scan: async (keepReading, scannedSize, onError) => {
    const text = await readLastAssistantFromTranscriptAsync(
      transcriptPath,
      keepReading,
      scannedSize,
      onError,
      format
    )
    return text ? { text } : undefined
  },
  retryDelayMs: (attempt) =>
    attempt < REPLY_RETRY_ATTEMPTS[format] ? ASSISTANT_MESSAGE_RETRY_MS : undefined
})
