// Why: the single security boundary for the bundled CLI — auth-token enforcement, metadata publication, transport orchestration.
import { basename, join } from 'node:path'
import { stat } from 'node:fs/promises'
import { RuntimeRpcRequestAdmission } from './runtime-rpc-request-admission'
import type { OrcaRuntimeRpcServerOptions } from './runtime-rpc-request-admission'
import type { RuntimeTransportMetadata } from '../../../../shared/remote-runtime/bootstrap/runtime-bootstrap'
import type { RpcTransport } from '../transport'
import { UnixSocketTransport } from '../transports/unix-socket-transport'
import {
  createRuntimeTransportMetadata,
  runtimeSocketDirs,
  sweepOrphanedRuntimeSockets
} from './runtime-rpc-socket-metadata'
import {
  daemonSocketDirIsTrusted,
  ensureDaemonSocketDir
} from '../../../daemon/endpoint/publication/daemon-socket-endpoint-path'
import { errorMessage } from '../../../../shared/errors/error-message'

export type RuntimeRpcClientActivity = {
  openConnections: number
  requestsInFlight: number
  lastRequestAt: number
}

export class OrcaRuntimeRpcServer extends RuntimeRpcRequestAdmission {
  async start(): Promise<void> {
    if (this.activeTransports.length > 0) {
      return
    }

    const transportMeta = createRuntimeTransportMetadata(
      this.userDataPath,
      this.pid,
      this.platform,
      this.runtime.getRuntimeId()
    )

    // Verify a relocated dir's owner before anything lists or unlinks inside it.
    if (transportMeta.kind === 'unix') {
      ensureDaemonSocketDir(transportMeta.endpoint)
    }

    // Sweep sockets orphaned by SIGKILL/OOM; Windows pipes leave no files.
    if (this.platform !== 'win32') {
      for (const dir of runtimeSocketDirs(this.userDataPath)) {
        if (
          dir === this.userDataPath ||
          ((await stat(dir).then(
            () => true,
            () => false
          )) &&
            daemonSocketDirIsTrusted(join(dir, basename(transportMeta.endpoint))))
        ) {
          sweepOrphanedRuntimeSockets(dir, this.pid)
        }
      }
    }

    const socketTransport = new UnixSocketTransport({
      endpoint: transportMeta.endpoint,
      kind: transportMeta.kind as 'unix' | 'named-pipe',
      keepaliveIntervalMs: this.keepaliveIntervalMs
    })

    // Always reply on unexpected throws so clients and dispatch controllers cannot be stranded.
    socketTransport.onMessage((msg, reply, context) => {
      void this.trackClientRequest(() => this.handleMessage(msg, context))
        .then((response) => {
          reply(JSON.stringify(response))
        })
        .catch((error) => {
          const message = errorMessage(error)
          // Recover request id best-effort so clients can correlate failure.
          let id = 'unknown'
          try {
            const parsed = JSON.parse(msg) as { id?: unknown }
            if (typeof parsed.id === 'string' && parsed.id.length > 0) {
              id = parsed.id
            }
          } catch {}
          reply(JSON.stringify(this.buildError(id, 'internal_error', message)))
        })
    })

    await socketTransport.start()

    const activeTransports: RpcTransport[] = [socketTransport]
    const transportsMeta: RuntimeTransportMetadata[] = [transportMeta]

    // Set live endpoint/token before metadata publication.
    this.activeTransports = activeTransports
    this.transports = transportsMeta

    try {
      this.writeMetadata()
    } catch (error) {
      // Without metadata CLI cannot discover runtime; close transports rather than serve invisibly.
      this.activeTransports = []
      this.transports = []
      await Promise.all(activeTransports.map((t) => t.stop().catch(() => {}))).catch(() => {})
      throw error
    }

    this.watchMetadataOwnership()
  }

  /** Each bot's teammates with a share device on it: who already accepted its share. No share devices exist without the pairing stack. */
  reachedAccounts(): ReadonlyMap<string, ReadonlySet<string>> {
    return new Map()
  }

  /** Why: test-only seam — runs one ownership check instead of waiting out the poll interval. */
  checkRuntimeMetadataOwnership(): Promise<void> {
    return this.metadataOwnershipWatch?.check() ?? Promise.resolve()
  }

  /** What a host's idle exit reads to know whether any client is still using this server. */
  readClientActivity(): RuntimeRpcClientActivity {
    return {
      openConnections: 0,
      requestsInFlight: this.clientRequestsInFlight,
      lastRequestAt: this.lastClientRequestAt
    }
  }

  /** Opens a committed update candidate to clients and lets them discover it. */
  openCommittedAdmission(): void {
    if (this.candidateFenced) {
      this.candidateFenced = false
      this.writeMetadata()
      this.watchMetadataOwnership()
    }
  }

  /** Refuses every later message undispatched; 4410 promises nothing unanswered ran, else 1012. */
  fenceForIdleStop(): void {
    this.idleStopFenced = true
  }

  async stop(): Promise<void> {
    // Fence new exposure and await pending rebind before snapshotting transports, or late wide listeners can leak into cleared arrays (STA-2370).
    this.stopping = true
    const transports = this.activeTransports
    this.activeTransports = []
    this.transports = []
    this.metadataOwnershipWatch?.stop()
    this.metadataOwnershipWatch = null
    const stopResults = await Promise.allSettled(
      transports.map(async (transport) => transport.stop())
    )
    const failedStop = stopResults.find((result) => result.status === 'rejected')
    if (failedStop?.status === 'rejected') {
      throw failedStop.reason
    }
    // Shared userData may describe another live runtime; do not erase its metadata.
  }
}
