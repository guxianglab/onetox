import { BACKEND_CORE_IPC_INVOKE_CHANNELS } from '../../shared/backend/backend-runtime-contract'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { registerLazyBackendIpcGroup } from './backend-core-ipc-host'
import type { BackendExposedCoreServices } from './core-runtime'

const channelsByPrefix = (prefix: string) =>
  BACKEND_CORE_IPC_INVOKE_CHANNELS.filter((c) => c.startsWith(prefix))

export type RegisterBackendCoreIpcOptions = {
  registrar: IpcHandleRegistrar
  runtime: OrcaRuntimeService
  store: Store
  services: BackendExposedCoreServices
}

/** Registers Row 7a IPC groups (automations, worktree hooks) in the desktop backend. */
export function registerBackendCoreIpcHandlers(opts: RegisterBackendCoreIpcOptions): void {
  const { registrar, runtime, store, services } = opts
  registerLazyBackendIpcGroup(registrar, channelsByPrefix('automations:'), async (ipc) => {
    const { registerAutomationHandlers } = await import('../ipc/automations')
    registerAutomationHandlers(store, services.automations, ipc)
  })
  registerLazyBackendIpcGroup(registrar, channelsByPrefix('hooks:'), async (ipc) => {
    const [check, inspect, files] = await Promise.all([
      import('../ipc/hooks/register-worktree-hook-check-handler'),
      import('../ipc/hooks/register-worktree-hook-inspection-handler'),
      import('../ipc/hooks/register-worktree-hook-file-handlers')
    ])
    check.registerWorktreeHookCheckHandler({ store, runtime }, ipc)
    inspect.registerWorktreeHookInspectionHandler({ store }, ipc)
    files.registerWorktreeHookFileHandlers({ store }, ipc)
  })
}
