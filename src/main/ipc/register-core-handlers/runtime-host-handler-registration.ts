import type { Store } from '../../persistence/loading-store/store'
import { registerRuntimeEnvironmentHandlers } from '../runtime-environments/runtime-environments'

export async function registerRuntimeHostHandlers(
  store: Store,
  hostInitialization?: Promise<void>
): Promise<void> {
  await registerRuntimeEnvironmentHandlers(store, () => null, hostInitialization)
}
