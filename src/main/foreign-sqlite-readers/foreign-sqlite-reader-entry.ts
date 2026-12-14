import { parentPort } from 'node:worker_threads'
import { handleOpenCodeSqliteRequest } from '../native-chat/opencode-reader/reader-transport/session-scanner-opencode-sqlite-dispatch'
import type { OpenCodeSqliteWorkerRequest } from '../native-chat/opencode-reader/reader-transport/session-scanner-opencode-sqlite-worker-protocol'
import { handleForeignSqliteReaderRequest } from './foreign-sqlite-reader-dispatch'
import type {
  ForeignSqliteReaderRequest,
  ForeignSqliteReaderResponse
} from './foreign-sqlite-reader-protocol'
import { installWorkerSendLedger } from '../worker-threads/worker-send-ledger'

installWorkerSendLedger('orca-foreign-sqlite-reader')

// Keep OpenCode dispatch separate because relays bundle it without the other readers.

if (!parentPort) {
  throw new Error('Foreign SQLite reader worker must run with a parent port.')
}
const port = parentPort

type ReaderRequest = OpenCodeSqliteWorkerRequest | ForeignSqliteReaderRequest

// A Record so a new OpenCode request kind fails typecheck until it is routed here.
const OPENCODE_REQUEST_KINDS: Record<OpenCodeSqliteWorkerRequest['kind'], true> = {
  list: true,
  parse: true,
  capture: true,
  'native-page': true,
  'native-signal': true,
  'hermes-history': true,
  'hermes-exists': true,
  'fork-coverage': true,
  'stored-session-ids': true,
  'antigravity-summary-workspaces': true,
  'antigravity-summary-workspaces-close': true,
  'antigravity-summary-titles': true
}

function isOpenCodeRequest(request: ReaderRequest): request is OpenCodeSqliteWorkerRequest {
  return Object.hasOwn(OPENCODE_REQUEST_KINDS, request.kind)
}

function handle(request: ReaderRequest): Promise<ForeignSqliteReaderResponse> {
  if (isOpenCodeRequest(request)) {
    return handleOpenCodeSqliteRequest(request)
  }
  return Promise.resolve(handleForeignSqliteReaderRequest(request))
}

port.on('message', (request: ReaderRequest) => {
  void handle(request).then((response) => {
    try {
      port.postMessage(response)
    } catch {
      // Reply with a serialization failure instead of leaving the client waiting for its timeout.
      port.postMessage({
        id: request.id,
        ok: false,
        error: 'Foreign SQLite reader result could not be serialized.'
      })
    }
  })
})
