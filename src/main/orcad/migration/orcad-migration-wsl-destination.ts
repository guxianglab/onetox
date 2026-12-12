// In-place WSL moves needed the desktop-launched orcad in the source distro; WSL hosts are gone.
import type { OrcadMigrationManifestSource } from '../../../shared/orcad-migration/orcad-migration-manifest'
import { isOrcadMigrationLocalWslSource } from '../../../shared/orcad-migration/orcad-migration-source-kind'

export const ORCAD_MIGRATION_SOURCE_NOT_THIS_HOST = 'orcad_migration_source_not_this_host'

export function servesLocalWslMigrationSource(): boolean {
  return false
}

// E2E hosts stand in for a WSL host's orcad; a real one no longer exists.
export const ORCA_E2E_WSL_MOVE_DESTINATION_ENV = 'ORCA_E2E_WSL_MOVE_DESTINATION'

/**
 * Whether this host is a WSL move's destination: it installs moved panes' terminal history and
 * serves their stored scrollback. Every other host keeps that wire surface off.
 */
export function servesWslMovedPaneHistory(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[ORCA_E2E_WSL_MOVE_DESTINATION_ENV] === '1'
}

export function assertOrcadMigrationSourceServedHere(
  source: OrcadMigrationManifestSource
): void {
  if (!isOrcadMigrationLocalWslSource(source)) {
    return
  }
  // No host serves a WSL distro's paths any more, whatever the manifest claims.
  throw new Error(ORCAD_MIGRATION_SOURCE_NOT_THIS_HOST)
}
