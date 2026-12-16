// A host's connector bot RPC (`bots.*`), run on that host as its own OneTox account: this app's runtime
// for its own bots, a paired server's for the server's.
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import type { ConnectorLarkResult } from '../../../shared/connector-bot-lark-contract'
import { botHostTarget } from './bot-hosts'

export { call as connectorHostCall }

/** An unreachable host, or one too old to have the method, reads as the caller's plain failure. */
function call<T>(
  hostId: ExecutionHostId,
  method: string,
  params?: unknown,
  timeoutMs?: number
): Promise<ConnectorLarkResult<T>> {
  return callRuntimeRpc<ConnectorLarkResult<T>>(botHostTarget(hostId), method, params, {
    timeoutMs
  }).catch(() => ({
    ok: false,
    error: 'cloud_error'
  }))
}
