import { advertisedOrcadMigrationBlobCapabilities } from '../../../shared/orcad-migration/orcad-migration-blob-transfer'

/**
 * Migration blob kinds this host installs. Moved panes' terminal history and the stored-scrollback
 * read stayed off everywhere but a WSL host, and WSL hosts are gone.
 */
export function advertisedOrcadMigrationDestinationCapabilities(): string[] {
  return [...advertisedOrcadMigrationBlobCapabilities()]
}
