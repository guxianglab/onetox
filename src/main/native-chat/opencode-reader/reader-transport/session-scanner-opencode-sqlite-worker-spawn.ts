import { openCodeTranscriptPageLimit } from '../../../../shared/agent-session/lifecycle/provider-handles/opencode-transcript-page-limit'
import { getNativeOpenCodeSqliteClient } from './session-scanner-opencode-sqlite-shared-client'

/** A native chat read on the shared native SQLite reader. */
async function readNativeChatForHost(
  request: {
    kind: 'native-page' | 'native-signal'
    dbPath: string
    sessionId: string
    limit?: number
    beforeMessageRowId?: number
    agent?: 'zcode'
  },
  signal?: AbortSignal
) {
  return (await getNativeOpenCodeSqliteClient()).readNativeChat(request, signal)
}

export async function readOpenCodeTranscriptPageViaWorker(
  args: {
    dbPath: string
    sessionId: string
    limit: number
    beforeMessageRowId?: number
    agent?: 'zcode'
  },
  signal?: AbortSignal
) {
  const value = await readNativeChatForHost(
    { ...args, limit: openCodeTranscriptPageLimit(args.limit), kind: 'native-page' },
    signal
  )
  if (value !== null && !('items' in value)) {
    throw new Error('Invalid OpenCode transcript page')
  }
  return value
}

export async function readOpenCodeTranscriptSignalViaWorker(
  args: {
    dbPath: string
    sessionId: string
    agent?: 'zcode'
  },
  signal?: AbortSignal
) {
  const value = await readNativeChatForHost({ ...args, kind: 'native-signal' }, signal)
  if (value !== null && !('messageCount' in value)) {
    throw new Error('Invalid OpenCode transcript signal')
  }
  return value
}

export async function readOpenCodeForkCoverageViaWorker(
  args: { dbPath: string; sessionId: string; sourceSessionId: string },
  signal?: AbortSignal
): Promise<string[]> {
  return (await getNativeOpenCodeSqliteClient()).readForkCoverage(args, signal)
}
