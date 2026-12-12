import { isWebClientLocation } from '../../../app-shell/platform/web-client-location'
import { useAppStore } from '../../../store/index'
import { isRuntimeHostContactRevoked } from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import type { StatusBarItem } from '../../../../../shared/ui-chrome/ui-chrome-types'
import { isStatusBarItemAvailable } from './status-bar-agent-gating'

/** Keep CLI toggles visible until detection proves their agent missing; remote hosts have their own PATH. */
export function useAvailableStatusBarToggles<T extends { id: StatusBarItem }>(
  toggles: readonly T[]
): T[] {
  const detectedAgentIds = useAppStore((s) => s.detectedAgentIds)
  const webClient = isWebClientLocation()
  const hasRemoteEnvironments = useAppStore(
    (s) =>
      !webClient &&
      (s.runtimeEnvironments ?? []).some(
        (env) => !isRuntimeHostContactRevoked(s.runtimeStatusByEnvironmentId?.get(env.id))
      )
  )
  const effectiveDetectedAgentIds = hasRemoteEnvironments ? null : detectedAgentIds
  return toggles.filter((t) => isStatusBarItemAvailable(t.id, effectiveDetectedAgentIds))
}
