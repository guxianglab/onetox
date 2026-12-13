import type {
  MobilePushRegisterInput,
  MobilePushRegisterResult,
  MobilePushTestResult
} from '../../../shared/notifications/mobile-push-contract'
import type { OrcaRuntimeService } from '../orca-runtime'
import type { OrcaRuntimeRpcServer } from '../rpc/server/runtime-rpc'
import type { ExecutionHostPushCoverage } from './push-burst-slots'

type DesktopPushServiceOptions = {
  runtime: OrcaRuntimeService
  runtimeRpc: OrcaRuntimeRpcServer
  gatewayUrl: string
  coverage?: ExecutionHostPushCoverage
}

/** Mobile push gateway delivery was removed with the cloud/mobile relay stack. */
export class DesktopPushService {
  static create(_options: DesktopPushServiceOptions): DesktopPushService | null {
    return null
  }

  start(): void {}

  stop(): void {}

  async test(_deviceId: string): Promise<MobilePushTestResult> {
    return { ok: false, error: 'Mobile push is not available in this build.' }
  }

  async register(_input: MobilePushRegisterInput): Promise<MobilePushRegisterResult> {
    return { registered: false, error: 'Mobile push is not available in this build.' }
  }

  async unregister(_deviceId: string): Promise<{ unregistered: boolean }> {
    return { unregistered: false }
  }

  coveredTokens(): Set<string> {
    return new Set()
  }
}
