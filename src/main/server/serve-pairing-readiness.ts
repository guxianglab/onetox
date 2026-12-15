import { assertServeProjectRoot } from './serve-pairing-output'
import type { ServeReadiness, ServeReadinessOutput } from './serve-readiness'

export async function buildServePairingReadiness(): Promise<
  Pick<ServeReadiness, 'boundEndpoint' | 'advertisedEndpoint' | 'pairing'>
> {
  // Client pairing is gone: nothing is bound, nothing is advertised, and no offer exists.
  return {
    boundEndpoint: null,
    advertisedEndpoint: null,
    pairing: {
      available: false,
      reason: 'websocket_unavailable',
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
