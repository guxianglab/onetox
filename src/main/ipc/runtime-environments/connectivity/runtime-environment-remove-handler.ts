import { ipcMain } from 'electron'
import {
  removeEnvironment,
  resolveEnvironment
} from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import {
  redactRuntimeEnvironment,
  type RuntimeEnvironmentRemoval
} from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { retireRemovedRuntimeEnvironment } from '../catalog/runtime-environment-removal-cleanup'
import { runBeforeRuntimeEnvironmentRemoval } from '../catalog/runtime-environment-removal-hooks'
import { removeRedundantManagedPairing } from '../catalog/runtime-environment-redundant-managed-removal'
import { closeRemoteRuntimeRequestConnection } from '../connections/runtime-environment-request-connections'
import type { Store } from '../../../persistence/loading-store/store'

export type ConnectivityHandlerOptions = {
  store: Store
  getUserDataPath: () => string
  invalidateTransport: (environmentId: string) => Promise<void> | void
}

export function closeLegacySelectorTransport(selector: string, environmentId: string): void {
  if (selector === environmentId) {
    return
  }
  closeRemoteRuntimeRequestConnection(selector)
}

/** Removing a server pairing: through the service that owns it, or from the store. */
export function registerRuntimeEnvironmentRemoveHandler({
  store,
  getUserDataPath,
  invalidateTransport
}: ConnectivityHandlerOptions): void {
  ipcMain.handle(
    'runtimeEnvironments:remove',
    async (
      _event,
      args: { selector: string }
    ): Promise<RuntimeEnvironmentRemoval | Promise<RuntimeEnvironmentRemoval>> => {
      const environment = await resolveEnvironment(getUserDataPath(), args.selector)
      if (store.getSettings().activeRuntimeEnvironmentId === environment.id) {
        throw new Error(
          'This server is the default host for new projects. Make another host the default in Remote OneTox servers settings before removing it.'
        )
      }
      const redundantManagedRemoval = await removeRedundantManagedPairing(
        getUserDataPath(),
        environment
      )
      if (redundantManagedRemoval) {
        closeLegacySelectorTransport(args.selector, environment.id)
        return redundantManagedRemoval
      }
      // While the pairing still holds its credential: what its agents' asks are owed goes back first.
      await runBeforeRuntimeEnvironmentRemoval(environment.id)
      const removed = await removeEnvironment(getUserDataPath(), args.selector)
      void retireRemovedRuntimeEnvironment(
        removed.id,
        invalidateTransport,
        store,
        getUserDataPath()
      )
      closeLegacySelectorTransport(args.selector, removed.id)
      return { removed: redactRuntimeEnvironment(removed) }
    }
  )
}
