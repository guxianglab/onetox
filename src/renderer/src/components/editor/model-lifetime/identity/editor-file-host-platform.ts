import type { AppState } from '@/store/types'
import {
  runtimeHostStatusEntry,
  type RuntimeStatuses
} from '@/store/slices/runtime-status/views/runtime-status-owner'
import type { OpenFile } from '@/store/slices/editor/types/open-file'
import { resolveHostPlatform } from '@/runtime/hosts/platform/execution-host-facts'
import { getLocalProjectExecutionRuntimeContext } from '@/runtime/hosts/preflight/local-preflight-context'
import {
  hostAuthorityFromOperationRoute,
  type HostAuthority
} from '../../../../../../shared/execution-host/host-authority'
import { lastVerifiedRuntimeStatus } from '../../../../../../shared/remote-runtime/host-status/runtime-host-status'
import { resolveEditorModelOwner } from './editor-model-owner'

type EditorFileHostRef = Pick<
  OpenFile,
  'worktreeId' | 'filePath' | 'runtimeEnvironmentId' | 'externalSshTargetId' | 'operationProvenance'
>

/** Serving endpoint plus location; a captured `at: 'local'` is local to that endpoint, not this client. */
export function resolveEditorFileHostAuthority(
  state: AppState,
  file: EditorFileHostRef
): HostAuthority | null {
  const captured = file.operationProvenance?.generation.authority
  if (captured) {
    return captured
  }
  const owner = resolveEditorModelOwner(file, state)
  if (!owner.hostId) {
    return null
  }
  const authority = hostAuthorityFromOperationRoute({
    executionHostId: owner.hostId,
    runtimeEnvironmentId: owner.environmentId
  })
  return authority === 'contradictory' ? null : authority
}

/** OS of the host that owns an open file; null while that host has not reported it. */
export function resolveEditorFileHostPlatform(
  state: AppState,
  statuses: RuntimeStatuses,
  file: EditorFileHostRef
): NodeJS.Platform | null {
  const authority = resolveEditorFileHostAuthority(state, file)
  if (!authority) {
    return null
  }
  const environmentId =
    authority.endpoint.kind === 'environment' ? authority.endpoint.environmentId : null
  if (environmentId) {
    return resolveServerPlatform(statuses, environmentId)
  }
  const local = resolveHostPlatform(state, statuses, {
    host: { kind: 'local', id: 'local' },
    nestedSshTargetId: null,
    sshOwnerEnvironmentId: null,
    workspacePath: file.filePath,
    projectRuntime: () => getLocalProjectExecutionRuntimeContext(state, file.worktreeId)
  })
  return local.kind === 'known' ? local.platform : null
}

function resolveServerPlatform(
  statuses: RuntimeStatuses,
  environmentId: string
): NodeJS.Platform | null {
  const status = lastVerifiedRuntimeStatus(runtimeHostStatusEntry(statuses, environmentId))
  const hostPlatform = status?.hostPlatform
  if (hostPlatform) {
    return hostPlatform
  }
  return null
}
