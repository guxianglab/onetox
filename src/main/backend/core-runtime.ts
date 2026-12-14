import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { startOrcadWithHost } from '../orcad/host-lifecycle/orcad-lifecycle'
import type { OrcadHandle, OrcadOptions } from '../orcad/serve-startup/orcad-start-contract'
import type { AutomationService } from '../automations/automation-service'
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { activateBackendServices } from './service-composition'
import { BackendCoreProfileShutdown } from './core-profile-shutdown'

export type BackendExposedCoreServices = {
  automations: AutomationService
}

export type BackendCoreHost = {
  userDataPath: string
  supervised: boolean
  options: OrcadOptions
  prepareCliLauncher(): Promise<void>
  prepareSecrets(userDataPath: string): Promise<void>
  runQuitHandlers(): void
  onProgress?(stage: string): void
  exposeRuntime?(
    runtime: OrcaRuntimeService,
    store: Store,
    services: BackendExposedCoreServices
  ): void
}

export async function startBackendCore(host: BackendCoreHost): Promise<OrcadHandle> {
  const { userDataPath } = host
  const profileShutdown = new BackendCoreProfileShutdown()
  const { readiness, instance, stop } = await startOrcadWithHost(
    userDataPath,
    (registerCleanup) =>
      activateBackendServices({
        supervised: host.supervised,
        registerCleanup,
        activate: async (cleanup) => {
          const { activateBackendRuntime } = await import('./core-runtime-activation')
          return activateBackendRuntime(host, cleanup, profileShutdown)
        }
      }),
    async () => {
      host.runQuitHandlers()
    },
    profileShutdown.checkpoint
  )
  const version = getAppEnvironment().getVersion()
  return {
    readiness,
    managedStop: { version, runtimeId: readiness.runtimeId, instance },
    stop
  }
}
