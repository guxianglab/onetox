import { OrcaRuntimeRpcServer } from '../../runtime/rpc/server/runtime-rpc'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { OrcadOptions } from '../serve-startup/orcad-start-contract'
import { orcadCandidateUncommitted } from '../host-lifecycle/orcad-supervisor-channel'
import { resolveOrcadWebClientRoot } from '../serve-startup/orcad-command-arguments'

export function createOrcadRuntimeRpcServer(
  runtime: OrcaRuntimeService,
  userDataPath: string,
  options: OrcadOptions
): OrcaRuntimeRpcServer {
  return new OrcaRuntimeRpcServer({
    runtime,
    userDataPath,
    fenceUntilCommitted: orcadCandidateUncommitted(),
    webClientRoot: resolveOrcadWebClientRoot(options.webClientRoot)
  })
}
