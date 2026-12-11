// A window's call to a paired host, once no share answered it first.
import {
  manuallyDisconnectedResponse,
  runtimeEnvironmentCallFailure
} from '../requests/runtime-environment-call-failure'
import { desktopChatCreationHistory } from '../../../runtime/client/navigation/desktop-chat-creation-history'
import { resolveEnvironment } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import type { RuntimeRpcResponse } from '../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { isRuntimeEnvironmentManuallyDisconnected } from './runtime-environment-manual-disconnect'
import {
  callPairedRuntimeEnvironment
} from '../requests/runtime-environment-transport-routing'
import { rendererOrchestrationEnvelope } from '../connections/runtime-environment-shared-control-envelope'

export type RecordRuntimeEnvironmentAnswer = (
  environment: Awaited<ReturnType<typeof resolveEnvironment>>,
  method: string,
  response: RuntimeRpcResponse<unknown>
) => void

export type WindowCallArgs = {
  selector: string
  method: string
  params?: unknown
  timeoutMs?: number
  responseTimeoutMs?: number
  expectedEnvironmentPairingRevision?: number
  expectedEnvironmentRuntimeId?: string
  background?: boolean
  wake?: boolean
  /** An orchestration write's retry key, as local IPC's `orchestration.requestId`. */
  orchestrationRequestId?: string
}

export async function callFromWindow(
  getUserDataPath: () => string,
  recordAnswer: RecordRuntimeEnvironmentAnswer | undefined,
  args: WindowCallArgs,
  _settingsReader?: unknown,
  _readDesktopConnectorAccount: () => string | null = () => null
): Promise<RuntimeRpcResponse<unknown>> {
  const environment = await resolveEnvironment(getUserDataPath(), args.selector)
  if (isRuntimeEnvironmentManuallyDisconnected(environment.id)) {
    return manuallyDisconnectedResponse(environment)
  }
  void desktopChatCreationHistory(getUserDataPath()).recordCreate(
    environment.id,
    args.method,
    args.params
  )
  let response: RuntimeRpcResponse<unknown>
  try {
    response = await callPairedRuntimeEnvironment(
      getUserDataPath(),
      environment.id,
      args.method,
      args.params,
      args.timeoutMs,
      args.expectedEnvironmentPairingRevision,
      rendererOrchestrationEnvelope(args.method, args.params, args.orchestrationRequestId),
      {
        expectedEnvironmentRuntimeId: args.expectedEnvironmentRuntimeId,
        responseTimeoutMs: args.responseTimeoutMs,
        background: args.background === true,
        wake: args.wake === true
      }
    )
  } catch (error) {
    const failure = runtimeEnvironmentCallFailure(environment, args.method, error)
    if (failure) {
      return failure
    }
    throw error
  }
  recordAnswer?.(environment, args.method, response)
  return isRuntimeEnvironmentManuallyDisconnected(environment.id)
    ? manuallyDisconnectedResponse(environment)
    : response
}
