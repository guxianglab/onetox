// In-place WSL moves needed the desktop-launched orcad in the source distro; WSL hosts are gone.
import type { OrcadMigrationManifestSource } from '../../../shared/orcad-migration/orcad-migration-manifest'
import { isOrcadMigrationLocalWslSource } from '../../../shared/orcad-migration/orcad-migration-source-kind'

export const ORCAD_MIGRATION_SOURCE_NOT_THIS_HOST = 'orcad_migration_source_not_this_host'

export function assertOrcadMigrationSourceServedHere(source: OrcadMigrationManifestSource): void {
  if (!isOrcadMigrationLocalWslSource(source)) {
    return
  }
  // No host serves a WSL distro's paths any more, whatever the manifest claims.
  throw new Error(ORCAD_MIGRATION_SOURCE_NOT_THIS_HOST)
}
