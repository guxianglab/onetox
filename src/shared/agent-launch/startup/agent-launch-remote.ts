import type { Repo } from '../../repository/repo-types'
import {
  getRepoExecutionHostId,
  parseExecutionHostId,
  type ParsedExecutionHost
} from '../../execution-host/execution-host'

/** SSH relays and OneTox servers put plain `orca` on PATH; the Linux `orca-ide` rename is for local desktops. */
export function launchHostIsRemote(hostKind: ParsedExecutionHost['kind']): boolean {
  return hostKind !== 'local'
}

export function repoIsRemote(
  repo: Pick<Repo, 'connectionId' | 'executionHostId'> & { path?: string | null }
): boolean {
  const hostKind = parseExecutionHostId(getRepoExecutionHostId(repo))?.kind ?? 'local'
  return launchHostIsRemote(hostKind)
}
