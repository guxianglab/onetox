import {
  isUnresolvedOwnerHostId,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { getHostSettingOverride } from '../../../../../shared/execution-host/host-setting-overrides'
import { getTranslatedExecutionHostLabel } from '@/runtime/hosts/display/execution-host-label'
import type { Translate } from '@/i18n/use-translate'
import { translate } from '@/i18n/i18n'
import { getExecutionHostIdForWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner'
import type { AppState } from '@/store/types'
import { sharedBotHostFor } from '@/runtime/hosts/shared-bot-hosts/shared-bot-host-catalog'
import { runtimeHostStatusEntry } from '@/store/slices/runtime-status/views/runtime-host-status-entry'
import { runtimeEnvironmentById } from '@/runtime/hosts/runtime-environment-catalog-index'
import type { SharedBotHostView } from '../../../../../shared/bots/shared-bot-hosts'

/** Prefer the user rename, then published machine label, then raw host ID. */
export function selectExecutionHostDisplayLabel(
  state: AppState,
  hostId: ExecutionHostId,
  options: {
    t?: Translate
    /** A caller that already follows the share catalog can pass its match, including null. */
    sharedHost?: SharedBotHostView | null
  } = {}
): string {
  const override = getHostSettingOverride(state.settings, hostId, 'displayLabel')
  if (override) {
    return override
  }
  const parsed = parseExecutionHostId(hostId)
  if (parsed?.kind === 'runtime') {
    const name = runtimeEnvironmentById(
      state.runtimeEnvironments,
      parsed.environmentId
    )?.name.trim()
    if (name) {
      return name
    }
    const shared =
      options.sharedHost === undefined
        ? sharedBotHostFor({ kind: 'environment', environmentId: parsed.environmentId })
        : options.sharedHost
    if (shared) {
      return (options.t ?? translate)('bots.share.ownersComputer', '{{name}}’s computer', {
        name: shared.ownerName
      })
    }
    const machineName = runtimeHostStatusEntry(
      state.runtimeStatusByEnvironmentId,
      parsed.environmentId
    )?.status?.machineName?.trim()
    if (machineName) {
      return machineName
    }
  }
  // Why: the unrenamed local label is English ("Local Mac"); renames above show as typed.
  return getTranslatedExecutionHostLabel(hostId, options.t)
}

/** Return null for contested ownership; unresolved-owner is routing bookkeeping, never a user-visible machine name. */
export function selectWorktreeHostDisplayLabel(state: AppState, worktreeId: string): string | null {
  const hostId = getExecutionHostIdForWorktree(state, worktreeId)
  if (isUnresolvedOwnerHostId(hostId)) {
    return null
  }
  return selectExecutionHostDisplayLabel(state, hostId)
}
