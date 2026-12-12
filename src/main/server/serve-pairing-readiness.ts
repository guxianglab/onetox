import type { OrcaRuntimeRpcServer } from '../runtime/rpc/server/runtime-rpc'
import { assertServeProjectRoot } from './serve-pairing-output'
import type { ServeReadiness, ServeReadinessOutput } from './serve-readiness'

export async function buildServePairingReadiness(
  options: {
    pairingAddress?: string | null
    noPairing?: boolean
    mobilePairing?: boolean
    grantDesktopControl?: boolean
  },
  rpc: Pick<OrcaRuntimeRpcServer, 'getWebSocketEndpoint' | 'createPairingOffer'>
): Promise<Pick<ServeReadiness, 'boundEndpoint' | 'advertisedEndpoint' | 'pairing'>> {
  void rpc
  // Client pairing is gone: the bound endpoint is the only advertised address, and no offer exists.
  return {
    boundEndpoint: null,
    advertisedEndpoint: options.pairingAddress ?? null,
    pairing: {
      available: false,
      reason: options.noPairing ? 'disabled_by_operator' : 'websocket_unavailable',
      guidance: 'Client pairing is not available in this build.'
    }
  }
}

export function servePublishMode(options: {
  recipeJson?: boolean
  projectRoot?: string | null
  json?: boolean
}): ServeReadinessOutput {
  return options.recipeJson && options.projectRoot
    ? { mode: 'recipe-json', projectRoot: assertServeProjectRoot(options.projectRoot) }
    : { mode: options.json ? 'json' : 'human' }
}
