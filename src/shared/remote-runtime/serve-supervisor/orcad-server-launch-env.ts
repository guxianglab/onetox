import { ORCAD_IDLE_TIMEOUT_ENV } from '../orcad-lifecycle/orcad-idle-exit'
import { ORCAD_MANAGED_ACTIVATION_ROOT_ENV } from './orcad-managed-launch-env'

/** The AppImage file `orca serve` runs from: orcad's slot has no Electron, so its browser helper launches this. */
export const ORCA_SERVE_APPIMAGE_ENV = 'ORCA_SERVE_APPIMAGE'

/**
 * What a client puts in a server's launch env. A user's own `orcad` started from one of the
 * server's shells is not that server, so every pane scrubs these.
 */
export const ORCAD_SERVER_LAUNCH_ENV_KEYS = [
  // Not client-managed.
  ORCAD_MANAGED_ACTIVATION_ROOT_ENV,
  // Keeps the default idle window.
  ORCAD_IDLE_TIMEOUT_ENV,
  // A user's own orcad must look up its own installed app.
  ORCA_SERVE_APPIMAGE_ENV
] as const
