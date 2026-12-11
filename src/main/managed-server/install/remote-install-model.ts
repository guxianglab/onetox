// Each install model owns its namespace; GC must never delete another model's live directories.
import {
  orcadArtifactFilenames,
  ORCAD_INSTALL_COMPLETE_FILENAME,
  ORCAD_VERSION_FILENAME
} from '../../../shared/remote-runtime/orcad-distribution/orcad-artifacts'

type RemoteInstallModelId = 'orcad'

type RemoteHostPlatform = { readonly os: string; readonly arch: string }

export type RemoteInstallModel = {
  readonly id: RemoteInstallModelId
  /** Leading segment of every version dir: `<dirPrefix>-<fullVersion>`. */
  readonly dirPrefix: string
  /** npm package name written into the remote `package.json` for native deps. */
  readonly nativeDepsPackageName: string
  readonly versionFilename: string
  readonly installCompleteFilename: string
  /** Files whose absence means a torn install, so the probe forces a re-deploy. */
  requiredArtifacts(host: RemoteHostPlatform): string[]
}

export const ORCAD_INSTALL_MODEL: RemoteInstallModel = {
  id: 'orcad',
  dirPrefix: 'orcad',
  nativeDepsPackageName: 'orca-orcad',
  versionFilename: ORCAD_VERSION_FILENAME,
  installCompleteFilename: ORCAD_INSTALL_COMPLETE_FILENAME,
  // libc does not change slot filenames; require the manifest for hashed page assets.
  requiredArtifacts: (host) => orcadArtifactFilenames(`${host.os}-${host.arch}`, [])
}

// This pattern also runs in awk ERE and PowerShell; use their shared [0-9] syntax.
const VERSION_PATTERN = String.raw`v?[0-9]+\.[0-9]+\.[0-9]+(\+[0-9a-f]+)?`

// Prefixes enter host globs, regexes and shell literals; reject metacharacters before interpolation.
function assertSafeDirPrefix(dirPrefix: string): void {
  if (!/^[a-z][a-z0-9-]*$/.test(dirPrefix)) {
    throw new Error(`Unsafe remote install dir prefix: ${JSON.stringify(dirPrefix)}`)
  }
}

export function remoteInstallDirName(model: RemoteInstallModel, fullVersion: string): string {
  assertSafeDirPrefix(model.dirPrefix)
  return `${model.dirPrefix}-${fullVersion}`
}

export function remoteInstallVersionDirRegex(model: RemoteInstallModel): RegExp {
  assertSafeDirPrefix(model.dirPrefix)
  return new RegExp(`^${model.dirPrefix}-(${VERSION_PATTERN})$`)
}
