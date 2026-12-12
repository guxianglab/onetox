import { catalogModelsFromModelDiscovery } from '../../../../../../../shared/native-chat/input/session-options/native-chat-discovered-catalog-models'
import {
  getCommitMessageModelDiscoveryHostKeyForLocalRuntime,
  getCommitMessageModelDiscoveryHostKeyForScope
} from '../../../../../../../shared/source-control/ai/generation/commit-message-host-key'
import { runtimeTargetForWorkspaceOwner } from '@/lib/workspace/ownership/resolve-owner'
import { getConnectionIdFromState } from '@/lib/workspace/ownership/connection-owner-resolution'
import {
  getLocalProjectExecutionRuntimeContext,
  getWslDistroFromPath
} from '@/runtime/hosts/preflight/local-preflight-context'
import { discoverRuntimeCommitMessageModels } from '@/runtime/source-control/git/runtime-git-generation-client'
import { getRuntimeGitScope } from '@/runtime/source-control/git/runtime-git-client-context'
import type { RuntimeGitContext } from '@/runtime/source-control/git/runtime-git-client-context'
import { useAppStore } from '@/store/index'
import { selectFileListWorktree } from '@/store/workspaces/selection/known-worktree-selection'
import type { AgentType } from '../../../../../../../shared/agent-status/contracts/agent-status-types'
import type { CatalogModel } from '../../../../../../../shared/agent-session/options/catalog-providers/agent-session-option-catalog-types'

export type NativeChatModelDiscoveryContext = {
  hostKey: string
  runtime: RuntimeGitContext
}

export function resolveNativeChatModelDiscoveryHostKey(
  state: Parameters<typeof getLocalProjectExecutionRuntimeContext>[0],
  worktreeId: string | null,
  worktreePath: string,
  scope: string | null | undefined
): string {
  if (scope !== null) {
    return getCommitMessageModelDiscoveryHostKeyForScope(scope)
  }
  const localProjectRuntime = getLocalProjectExecutionRuntimeContext(state, worktreeId)
  const wslDistro =
    localProjectRuntime?.status === 'resolved' && localProjectRuntime.runtime.kind === 'wsl'
      ? localProjectRuntime.runtime.distro
      : getWslDistroFromPath(worktreePath)
  return getCommitMessageModelDiscoveryHostKeyForLocalRuntime(wslDistro)
}

export function resolveNativeChatModelDiscoveryContext(
  terminalTabId: string
): NativeChatModelDiscoveryContext | null {
  const state = useAppStore.getState()
  const worktreeId =
    Object.entries(state.tabsByWorktree ?? {}).find(([, tabs]) =>
      tabs.some((tab) => tab.id === terminalTabId)
    )?.[0] ?? null
  const runtime = resolveWorktreeModelDiscoveryRuntime(state, worktreeId)
  if (!runtime) {
    return null
  }
  // The context omits a null connection id; the host key still needs it to mean "this machine".
  const scope = getRuntimeGitScope(runtime.target, getConnectionIdFromState(state, worktreeId))
  return {
    hostKey: resolveNativeChatModelDiscoveryHostKey(state, worktreeId, runtime.worktreePath, scope),
    runtime
  }
}

/** How to ask a worktree's owner for models; null when the owner cannot be named. */
export function resolveWorktreeModelDiscoveryRuntime(
  state: ReturnType<typeof useAppStore.getState>,
  worktreeId: string | null
): RuntimeGitContext | null {
  const connectionId = getConnectionIdFromState(state, worktreeId)
  if (worktreeId && connectionId === undefined) {
    return null
  }
  // Why: discovery asks the worktree's owner; an owner the rows can't name gets no models.
  const target = worktreeId
    ? runtimeTargetForWorkspaceOwner(state, { workspaceId: worktreeId })
    : ({ kind: 'local' } as const)
  if (!target) {
    return null
  }
  return {
    target,
    prefs: state.settings,
    worktreeId,
    worktreePath: selectFileListWorktree(state, worktreeId)?.path ?? '',
    ...(connectionId ? { connectionId } : {})
  }
}

export async function discoverNativeChatCatalogModels(
  agent: AgentType,
  context: RuntimeGitContext
): Promise<CatalogModel[] | null> {
  return catalogModelsFromModelDiscovery(
    agent,
    await discoverRuntimeCommitMessageModels(context, agent)
  )
}
