import type { ServeReadiness } from '../../server/serve-readiness'
import type { OrcadManagedStopContext } from '../../../shared/remote-runtime/orcad-lifecycle/orcad-stop-request'

export type OrcadOptions = {
  json?: boolean
  /** Print only the ephemeral-VM recipe line. */
  recipeJson?: boolean
  projectRoot?: string
  /** Slots have no browser client; orca serve supplies the installed app client. */
  webClientRoot?: string
}

export type OrcadHandle = {
  readiness: ServeReadiness
  managedStop: OrcadManagedStopContext
  stop(): Promise<void>
}
