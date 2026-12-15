/** Legacy SSH omits source.kind to preserve signed bytes/digests. Other kinds must set kind and omit sshTargetId:
 * older destinations strip unknown fields, then fail parsing instead of importing a non-SSH source as SSH. */
import type {
  OrcadMigrationLocalWslManifestSource,
  OrcadMigrationManifestSource,
  OrcadMigrationSshManifestSource
} from './orcad-migration-manifest'

export const ORCAD_MIGRATION_SSH_RELAY_SOURCE_KIND = 'ssh-relay' as const

export type OrcadMigrationSourceKind = typeof ORCAD_MIGRATION_SSH_RELAY_SOURCE_KIND

export const ORCAD_MIGRATION_SOURCE_KIND_UNKNOWN = 'orcad_migration_source_kind_unknown'

/** A manifest source as it travels: this build may not know every field a newer peer signed. */
export type OrcadMigrationWireSource = Readonly<Record<string, unknown>>

/** The WSL-host source kinds are retired: any named kind fails classification instead of importing. */
export function orcadMigrationManifestSourceKind(
  source: OrcadMigrationWireSource
): OrcadMigrationSourceKind {
  if (source.kind === undefined) {
    return ORCAD_MIGRATION_SSH_RELAY_SOURCE_KIND
  }
  // An explicit 'ssh-relay' is refused too: SSH has exactly one encoding, so one digest.
  throw new Error(ORCAD_MIGRATION_SOURCE_KIND_UNKNOWN)
}

export function isOrcadMigrationLocalWslSource(
  source: OrcadMigrationManifestSource
): source is OrcadMigrationLocalWslManifestSource {
  return 'kind' in source && source.kind === 'local-wsl'
}

/** For the SSH conversion's own steps: a WSL manifest reaching them is a bug, never a fallback. */
export function requireOrcadMigrationSshSource(
  source: OrcadMigrationManifestSource
): OrcadMigrationSshManifestSource {
  if (isOrcadMigrationLocalWslSource(source)) {
    throw new Error('orcad_migration_source_not_ssh')
  }
  return source
}
