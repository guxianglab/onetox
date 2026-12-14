import type { AgentJournalTypedBy } from '../../../../shared/agent-session/journal/agent-journal-typed-by'
import type { DeviceSelfRpcContext, RpcContext } from '../core'
import { isAgentRpcCaller, type RpcCallerIdentity } from './rpc-caller-identity'
import type { RpcCallerScope } from './rpc-caller-scope'
import { isOwnersView } from '../../../bots/team-share/teammate-view-caller'

/** Where a message was typed, from the transport alone; unknown callers stamp nothing. */
export function typedByOf(context: {
  caller?: RpcCallerIdentity | undefined
  callerScope?: RpcCallerScope | undefined
  clientKind?: RpcContext['clientKind']
  deviceSelf?: Pick<DeviceSelfRpcContext, 'orcaAccount'> | undefined
  runtime?: unknown
}): AgentJournalTypedBy | undefined {
  const { caller } = context
  // The owner typing in a teammate's workspace from his own window types as himself.
  if (caller?.kind === 'desktop' || isOwnersView(context.callerScope)) {
    return { by: 'host' }
  }
  if (caller?.kind === 'local-cli') {
    return { by: 'agent' }
  }
  if (caller?.kind !== 'paired-device') {
    return undefined
  }
  // An agent's CLI over a device's pairing is still that device's: whom it acts for reads it.
  if (isAgentRpcCaller(caller)) {
    return {
      by: 'agent',
      deviceId: caller.deviceId
    }
  }
  return { by: 'device', deviceId: caller.deviceId }
}
