import { useMemo } from 'react'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { useAppStore } from '@/store/index'
import { getPairedWebClientEnvironmentId } from '@/app-shell/platform/paired-web-client-host'
import type { PublicKnownRuntimeEnvironment } from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { getManagedOrcadSshTargetId } from '../../../../../shared/execution-host/managed-orcad-execution-host'
import {
  EMPTY_AUTOMATION_SSH_SOURCE,
  type AutomationCatalogRuntimeSource,
  type AutomationHostCatalogSource
} from './automation-host-catalog-source'

/** Centralize live mirrored runtime subscriptions whose reference identities drive catalog memoization. */

type AutomationHostCatalogSourceStateInput = {
  runtimeEnvironments: readonly PublicKnownRuntimeEnvironment[]
}

export type AutomationHostCatalogSourceState = Pick<
  AutomationHostCatalogSource,
  'desktopSsh' | 'runtimes' | 'desktopAliasEnvironmentId' | 'runtimeCatalogSettled'
>

export function useAutomationHostCatalogSourceState({
  runtimeEnvironments
}: AutomationHostCatalogSourceStateInput): AutomationHostCatalogSourceState {
  const runtimeStatusByEnvironmentId = useRuntimeStatusByEnvironmentId()
  const runtimeCatalogSettled = useAppStore((s) => s.runtimeEnvironmentCatalogSettled)

  const runtimes = useMemo(
    (): AutomationCatalogRuntimeSource[] =>
      runtimeEnvironments.map((environment) => {
        const status = runtimeStatusByEnvironmentId.get(environment.id)
        const managedSshTargetId = getManagedOrcadSshTargetId(environment)
        return {
          environmentId: environment.id,
          label: environment.name,
          // Use creation time until a pairing revision exists, matching owner refs so re-pairs still change identity.
          pairingRevision: environment.pairingRevision ?? environment.createdAt,
          status: status ? { status: status.status } : undefined,
          ssh: undefined,
          ...(managedSshTargetId ? { managedSshTargetId } : {})
        }
      }),
    [runtimeEnvironments, runtimeStatusByEnvironmentId]
  )

  // A web client's local calls are its paired server's, so Desktop and that runtime are one authority.
  const desktopAliasEnvironmentId = getPairedWebClientEnvironmentId({ runtimeEnvironments })

  // Memoized: consumers key whole-catalog rebuilds on this object's identity.
  return useMemo(
    () => ({
      desktopSsh: EMPTY_AUTOMATION_SSH_SOURCE,
      runtimes,
      desktopAliasEnvironmentId,
      runtimeCatalogSettled
    }),
    [runtimes, desktopAliasEnvironmentId, runtimeCatalogSettled]
  )
}
