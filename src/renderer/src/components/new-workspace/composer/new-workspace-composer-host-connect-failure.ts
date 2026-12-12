import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'
import type { NeedsSetupProjectHostOption } from '../../../lib/workspace/creation/project-host-setup-options'

export function toastHostConnectFailure(
  action: NonNullable<NeedsSetupProjectHostOption['connectAction']>,
  error: unknown
): void {
  const fallback = translate(
    'auto.components.NewWorkspaceComposerCard.hostConnectionFailed',
    'Connection failed'
  )
  // Why: a typed envelope failure already carries the host's message; only IPC wrappers need stripping.
  toast.error(
    error instanceof RuntimeRpcCallError ? error.message : extractIpcErrorMessage(error, fallback)
  )
}
