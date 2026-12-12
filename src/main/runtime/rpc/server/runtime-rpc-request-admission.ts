import { randomBytes } from 'node:crypto'
import type { RuntimeMetadata, RuntimeTransportMetadata } from '../../../../shared/remote-runtime/bootstrap/runtime-bootstrap'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { RpcDispatcher } from '../dispatcher'
import {
  DEFAULT_LAZY_RPC_METHOD_GROUPS,
  EAGER_RPC_METHODS
} from '../methods/eager-rpc-method-registry'
import type { RpcMessageContext, RpcTransport } from '../transport'
import type {
  PairingAdminRpcContext,
  RpcAnyMethodDeclaration,
  RpcRequest,
  RpcResponse
} from '../core'
import { eraseRpcMethods, isStreamingMethod } from '../core'
import { errorResponse } from '../responses/rpc-response'
import {
  RUNTIME_IDLE_STOPPED_ERROR_CODE,
  RUNTIME_IDLE_STOPPED_MESSAGE
} from '../../../../shared/remote-runtime/orcad-lifecycle/orcad-idle-stop-signal'
import {
  classifyRuntimeLongPoll,
  AGENT_WAIT_LONG_POLL_CAP,
  ASK_LONG_POLL_SHARE,
  BROWSER_HOST_LONG_POLL_SHARE,
  KEEPALIVE_INTERVAL_MS,
  LONG_POLL_CAP,
  SPECIALIZED_LONG_POLL_SHARE,
  type RuntimeLongPollClass
} from './runtime-rpc-long-poll'
import { OWNER_RPC_CALLER_SCOPE, type RpcCallerScope } from '../callers/rpc-caller-scope'
import { LOCAL_CLI_RPC_CALLER } from '../callers/rpc-caller-identity'
import { RuntimeBinaryMessageRouter } from './runtime-binary-message-router'
import { RuntimeBinaryChannels } from './runtime-binary-channels'
import type { TerminalStreamFrame } from '../../../../shared/terminal/stream/terminal-stream-protocol'
import type { RuntimeMetadataOwnershipWatch } from './runtime-metadata-ownership-watch'
import {
  watchRuntimeMetadataOwnership,
  RUNTIME_METADATA_OWNERSHIP_POLL_MS
} from './runtime-metadata-ownership-watch'
import { writeRuntimeMetadata } from './runtime-metadata'

// Short calls that stop on disconnect without long-poll keepalives or admission slots.
const DISCONNECT_FORWARDED_METHODS = new Set([
  'browser.eval',
  'linear.commentEdit',
  'linear.commentDelete'
])

export const DEFAULT_WS_PORT = 6768

// Unpaired desktop starts on loopback; explicit network pairing or serve may expose interfaces (STA-2370).
export const WS_BIND_HOST_LOOPBACK = '127.0.0.1'
export const WS_BIND_HOST_ALL_INTERFACES = '0.0.0.0'

// Which source addresses `orca serve` accepts, decided once at startup.
export type ServeNetworkSourceOptions = {
  allowPublic: boolean
  // Refuse public sources now, overriding grandfathering, remembered sightings and the pairing address.
  refusePublic?: boolean
  pairingAddress: string | null
}

export type OrcaRuntimeRpcServerOptions = {
  runtime: OrcaRuntimeService
  userDataPath: string
  pid?: number
  platform?: NodeJS.Platform
  // WebSocket transports served paired clients; the pairing stack is gone, so these are accepted and ignored.
  enableWebSocket?: boolean
  wsPort?: number
  preferPinnedWsPort?: boolean
  requirePinnedWsPort?: boolean
  exposeNetworkByDefault?: boolean
  pinnedBindHost?: string
  serveNetworkSources?: ServeNetworkSourceOptions
  onRemoteRuntimeClientReady?: {
    notify: () => void
    includeForwardedPairings: boolean
  }
  webClientRoot?: string
  // Test-only timing overrides; production keeps design §3.1 defaults.
  keepaliveIntervalMs?: number
  longPollCap?: number
  /** An update candidate binds its endpoints but answers nothing until `openCommittedAdmission`. */
  fenceUntilCommitted?: boolean
  // Why: test-only override for the ownership reclaim cadence.
  metadataOwnershipPollMs?: number
  // Why: tests may inject inert protocol stages before production authorization registers them.
  methods?: readonly RpcAnyMethodDeclaration[]
}

/** The retained server base: dispatcher wiring, auth token, long-poll admission and metadata publication. */
export class RuntimeRpcRequestAdmission {
  protected readonly runtime: OrcaRuntimeService
  protected readonly dispatcher: RpcDispatcher
  protected readonly streamingMethods: ReadonlySet<string>
  protected readonly userDataPath: string
  protected readonly pid: number
  protected readonly platform: NodeJS.Platform
  protected readonly authToken = randomBytes(24).toString('hex')
  protected readonly keepaliveIntervalMs: number
  protected readonly longPollCap: number
  protected readonly agentWaitLongPollCap: number
  protected readonly metadataOwnershipPollMs: number
  protected readonly askLongPollCap: number
  protected readonly browserHostLongPollCap: number
  protected readonly browserHostLongPollCapPerDevice: number
  protected readonly specializedLongPollCap: number
  protected activeTransports: RpcTransport[] = []
  protected transports: RuntimeTransportMetadata[] = []
  protected metadataOwnershipWatch: RuntimeMetadataOwnershipWatch | null = null
  // Stop fences new exposure and waits pending rebind before taking transport snapshots (STA-2370).
  protected stopping = false
  protected readonly binaryMessageRouter = new RuntimeBinaryMessageRouter()
  /** A channel closes like its stream's own socket would: its stream cleanups, then its handlers. */
  protected readonly binaryChannels = new RuntimeBinaryChannels((connectionId) => {
    this.runtime.cleanupSubscriptionsForConnection(connectionId)
    this.binaryMessageRouter.deleteConnection(connectionId)
  })
  protected activeLongPolls = 0
  protected activeAgentWaitLongPolls = 0
  // Why: subset of activeLongPolls held by orchestration.ask, fenced by askLongPollCap.
  protected activeAskLongPolls = 0
  protected activeBrowserHostLongPolls = 0
  protected readonly activeBrowserHostLongPollsByDevice = new Map<string, number>()
  protected clientRequestsInFlight = 0
  protected lastClientRequestAt = Date.now()
  // Set once an idle stop commits: from then on no client message is dispatched.
  protected idleStopFenced = false
  /** An update candidate answers no client and names no runtime until its cutover commits. */
  protected candidateFenced = false

  constructor({
    runtime,
    userDataPath,
    pid = process.pid,
    platform = process.platform,
    keepaliveIntervalMs = KEEPALIVE_INTERVAL_MS,
    longPollCap = LONG_POLL_CAP,
    metadataOwnershipPollMs = RUNTIME_METADATA_OWNERSHIP_POLL_MS,
    fenceUntilCommitted = false,
    methods
  }: OrcaRuntimeRpcServerOptions) {
    this.runtime = runtime
    const registeredMethods = methods ?? EAGER_RPC_METHODS
    const lazyGroups = methods ? [] : DEFAULT_LAZY_RPC_METHOD_GROUPS
    this.dispatcher = new RpcDispatcher({ runtime, methods: registeredMethods, lazyGroups })
    // By declaration, so every subscription, current or future, is classified the same way.
    this.streamingMethods = new Set([
      ...eraseRpcMethods(registeredMethods)
        .filter(isStreamingMethod)
        .map((method) => method.name),
      ...lazyGroups.flatMap((group) => group.streamingNames ?? [])
    ])
    this.userDataPath = userDataPath
    this.pid = pid
    this.platform = platform
    this.candidateFenced = fenceUntilCommitted
    this.keepaliveIntervalMs = keepaliveIntervalMs
    this.longPollCap = longPollCap
    this.agentWaitLongPollCap = AGENT_WAIT_LONG_POLL_CAP
    this.metadataOwnershipPollMs = metadataOwnershipPollMs
    // Derive reservation from any caller-selected cap; do not make it independently configurable.
    this.askLongPollCap = Math.max(1, Math.floor(longPollCap * ASK_LONG_POLL_SHARE))
    this.browserHostLongPollCap = Math.max(
      1,
      Math.floor(longPollCap * BROWSER_HOST_LONG_POLL_SHARE)
    )
    this.browserHostLongPollCapPerDevice = Math.max(1, Math.floor(this.browserHostLongPollCap / 2))
    this.specializedLongPollCap = Math.max(1, Math.floor(longPollCap * SPECIALIZED_LONG_POLL_SHARE))
  }

  // One-shot Unix requests use shared tokens from mode-0600 metadata (design §3.1).
  protected async handleMessage(
    rawMessage: string,
    context?: RpcMessageContext
  ): Promise<RpcResponse> {
    if (this.idleStopFenced || this.candidateFenced) {
      return this.idleStopRefusal(rawMessage)
    }
    // Oversized clients arrive as empty messages before transport closes them.
    if (!rawMessage) {
      return this.buildError('unknown', 'request_too_large', 'RPC request exceeds the maximum size')
    }

    const parsed = this.parseAndAuth(rawMessage)
    if ('error' in parsed) {
      return parsed.error
    }
    const { request, callerScope } = parsed

    // Only long polls consume admission slots; short RPCs bypass (design §7).
    const longPoll = classifyRuntimeLongPoll(request)
    const rejection = this.admitLongPoll(longPoll)
    if (rejection) {
      return this.buildError(request.id, 'runtime_busy', rejection)
    }
    if (longPoll && longPoll !== 'agent-wait') {
      // Arm keepalives for long polls that need them; local agent waits rely on socket idle suspension.
      context?.startKeepalive()
    }

    try {
      return await this.dispatcher.dispatch(request, {
        signal:
          longPoll ||
          request.method.startsWith('linear.') ||
          DISCONNECT_FORWARDED_METHODS.has(request.method)
            ? context?.signal
            : undefined,
        connectionSignal: context?.signal,
        caller: LOCAL_CLI_RPC_CALLER,
        callerScope,
        pairingAdmin:
          callerScope.kind === 'owner' && request.method.startsWith('pairing.')
            ? this.ownerPairingAdmin()
            : undefined
      })
    } finally {
      this.releaseLongPoll(longPoll)
    }
  }

  // Pairing admin context is gone with the pairing stack; no caller can reach a `pairing.` method.
  protected ownerPairingAdmin(): PairingAdminRpcContext | undefined {
    return undefined
  }

  // Share total/ask fences across transports: preserve short-RPC slots and reserve wait/check capacity from slow asks.
  protected admitLongPoll(
    longPoll: RuntimeLongPollClass | null,
    pairedDeviceId?: string
  ): string | null {
    if (!longPoll) {
      return null
    }
    if (longPoll === 'agent-wait') {
      if (this.activeAgentWaitLongPolls >= this.agentWaitLongPollCap) {
        return 'agent.wait capacity reached; retry with backoff'
      }
      this.activeAgentWaitLongPolls += 1
      return null
    }
    if (this.activeLongPolls >= this.longPollCap) {
      return 'long-poll capacity reached; retry with backoff'
    }
    if (
      (longPoll === 'ask' || longPoll === 'browser-host') &&
      this.activeAskLongPolls + this.activeBrowserHostLongPolls >= this.specializedLongPollCap
    ) {
      return longPoll === 'ask'
        ? 'orchestration.ask capacity reached; retry with backoff'
        : 'browser-host capacity reached; retry with backoff'
    }
    if (longPoll === 'ask' && this.activeAskLongPolls >= this.askLongPollCap) {
      return 'orchestration.ask capacity reached; retry with backoff'
    }
    if (
      longPoll === 'browser-host' &&
      (this.activeBrowserHostLongPolls >= this.browserHostLongPollCap ||
        (pairedDeviceId !== undefined &&
          (this.activeBrowserHostLongPollsByDevice.get(pairedDeviceId) ?? 0) >=
            this.browserHostLongPollCapPerDevice))
    ) {
      return 'browser-host capacity reached; retry with backoff'
    }
    this.activeLongPolls += 1
    if (longPoll === 'ask') {
      this.activeAskLongPolls += 1
    } else if (longPoll === 'browser-host') {
      this.activeBrowserHostLongPolls += 1
      if (pairedDeviceId !== undefined) {
        this.activeBrowserHostLongPollsByDevice.set(
          pairedDeviceId,
          (this.activeBrowserHostLongPollsByDevice.get(pairedDeviceId) ?? 0) + 1
        )
      }
    }
    return null
  }

  protected releaseLongPoll(longPoll: RuntimeLongPollClass | null, pairedDeviceId?: string): void {
    if (!longPoll) {
      return
    }
    if (longPoll === 'agent-wait') {
      this.activeAgentWaitLongPolls = Math.max(0, this.activeAgentWaitLongPolls - 1)
      return
    }
    this.activeLongPolls = Math.max(0, this.activeLongPolls - 1)
    if (longPoll === 'ask') {
      this.activeAskLongPolls = Math.max(0, this.activeAskLongPolls - 1)
    } else if (longPoll === 'browser-host') {
      this.activeBrowserHostLongPolls = Math.max(0, this.activeBrowserHostLongPolls - 1)
      if (pairedDeviceId !== undefined) {
        const remaining = (this.activeBrowserHostLongPollsByDevice.get(pairedDeviceId) ?? 1) - 1
        if (remaining > 0) {
          this.activeBrowserHostLongPollsByDevice.set(pairedDeviceId, remaining)
        } else {
          this.activeBrowserHostLongPollsByDevice.delete(pairedDeviceId)
        }
      }
    }
  }

  protected parseAndAuth(
    rawMessage: string
  ): { request: RpcRequest; callerScope: RpcCallerScope } | { error: RpcResponse } {
    let request: RpcRequest
    try {
      request = JSON.parse(rawMessage) as RpcRequest
    } catch {
      return { error: this.buildError('unknown', 'bad_request', 'Invalid JSON request') }
    }

    if (typeof request.id !== 'string' || request.id.length === 0) {
      return { error: this.buildError('unknown', 'bad_request', 'Missing request id') }
    }
    if (typeof request.method !== 'string' || request.method.length === 0) {
      return { error: this.buildError(request.id, 'bad_request', 'Missing RPC method') }
    }
    if (typeof request.authToken !== 'string' || request.authToken.length === 0) {
      return { error: this.buildError(request.id, 'unauthorized', 'Missing auth token') }
    }
    if (request.authToken === this.authToken) {
      return { request, callerScope: OWNER_RPC_CALLER_SCOPE }
    }
    return { error: this.buildError(request.id, 'unauthorized', 'Invalid auth token') }
  }

  protected buildError(id: string, code: string, message: string): RpcResponse {
    return errorResponse(id, { runtimeId: this.runtime.getRuntimeId() }, code, message)
  }

  /** Republishes metadata lost to a dead runtime. A fenced candidate has published none, so it starts at commit. */
  protected watchMetadataOwnership(): void {
    if (this.candidateFenced || this.metadataOwnershipWatch) {
      return
    }
    this.metadataOwnershipWatch = watchRuntimeMetadataOwnership({
      userDataPath: this.userDataPath,
      ownedPid: this.pid,
      ownedRuntimeId: this.runtime.getRuntimeId(),
      pollIntervalMs: this.metadataOwnershipPollMs,
      republish: () => {
        // Never publish torn-down endpoints.
        if (this.activeTransports.length === 0) {
          return
        }
        this.writeMetadata()
      },
      onReclaim: (previous) => {
        console.warn(
          `[runtime] Reclaimed orca-runtime.json from a dead runtime (pid ${previous?.pid ?? 'none'}); republished pid ${this.pid}.`
        )
      }
    })
  }

  protected writeMetadata(): void {
    if (this.candidateFenced) {
      return
    }
    const metadata: RuntimeMetadata = {
      runtimeId: this.runtime.getRuntimeId(),
      pid: this.pid,
      transports: this.transports,
      authToken: this.authToken,
      startedAt: this.runtime.getStartedAt()
    }
    writeRuntimeMetadata(this.userDataPath, metadata)
  }

  /** Counts a client message for idle exit, from receipt until its dispatch settles. */
  protected trackClientRequest<T>(work: () => Promise<T>): Promise<T> {
    this.clientRequestsInFlight += 1
    this.lastClientRequestAt = Date.now()
    return work().finally(() => {
      this.clientRequestsInFlight -= 1
      this.lastClientRequestAt = Date.now()
    })
  }

  /** The answer to a message that arrived while admission is fenced; never dispatched. */
  protected idleStopRefusal(rawMessage: string): RpcResponse {
    let id = 'unknown'
    try {
      const parsed: unknown = JSON.parse(rawMessage)
      if (
        typeof parsed === 'object' &&
        parsed !== null &&
        'id' in parsed &&
        typeof parsed.id === 'string' &&
        parsed.id.length > 0
      ) {
        id = parsed.id
      }
    } catch {}
    if (this.candidateFenced) {
      // No runtime id: a client waiting on a restart must not read this build as the new server yet.
      return errorResponse(
        id,
        { runtimeId: '' },
        'runtime_unavailable',
        'This server is still completing an update; retry shortly.'
      )
    }
    const meta = { runtimeId: this.runtime.getRuntimeId() }
    return errorResponse(id, meta, RUNTIME_IDLE_STOPPED_ERROR_CODE, RUNTIME_IDLE_STOPPED_MESSAGE)
  }

  protected registerBinaryStreamHandler(
    connectionId: string | undefined,
    streamId: number,
    handler: (frame: TerminalStreamFrame) => void
  ): () => void {
    return this.binaryMessageRouter.registerTerminalStream(connectionId, streamId, handler)
  }

  protected registerBinaryMessageHandler(
    connectionId: string | undefined,
    handler: (bytes: Uint8Array<ArrayBufferLike>) => void
  ): () => void {
    return this.binaryMessageRouter.registerRawMessage(connectionId, handler)
  }
}
