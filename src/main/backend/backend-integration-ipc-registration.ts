import {
  BACKEND_CORE_IPC_INVOKE_CHANNELS
} from '../../shared/backend/backend-runtime-contract'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import { registerLazyBackendIpcGroup } from './backend-core-ipc-host'

const channelsByPrefix = (prefix: string) =>
  BACKEND_CORE_IPC_INVOKE_CHANNELS.filter((c) => c.startsWith(prefix))

export type RegisterBackendIntegrationIpcOptions = {
  registrar: IpcHandleRegistrar
  store: Store
}

/** Registers Row 11a + 11b integration IPC groups (hosted review, link preview, GitLab) in the desktop backend. */
export function registerBackendIntegrationIpcHandlers(
  opts: RegisterBackendIntegrationIpcOptions
): void {
  const { registrar, store } = opts

  registerLazyBackendIpcGroup(registrar, channelsByPrefix('hostedReview:'), async (ipc) => {
    const { registerHostedReviewHandlers } = await import('../ipc/source-control/hosted-review')
    registerHostedReviewHandlers(store, ipc)
  })
  registerLazyBackendIpcGroup(registrar, channelsByPrefix('linkPreview:'), async (ipc) => {
    const { registerLinkPreviewHandlers } = await import('../ipc/link-preview')
    registerLinkPreviewHandlers(ipc)
  })
  registerLazyBackendIpcGroup(registrar, channelsByPrefix('gitlab:'), async (ipc) => {
    const { registerGitLabHandlers } = await import('../ipc/source-control/gitlab')
    registerGitLabHandlers(store, ipc)
  })
}
