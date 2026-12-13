import { hasAppEnvironment } from '../../../../shared/app-lifecycle/app-environment'
import { getManagedDataAccountService } from '../../../managed-data-accounts/service'
import type { AccountsSnapshot, RuntimeAccountServices } from './runtime-account-services'

export type RuntimeAccountsStreamSnapshot = {
  snapshot: AccountsSnapshot
  generations: readonly [number, number]
  usageRevision: number
}

export function readStreamDataAccountsSnapshot(): Pick<AccountsSnapshot, 'opencode'> {
  const snapshot: Pick<AccountsSnapshot, 'opencode'> = {}
  if (hasAppEnvironment()) {
    const service = getManagedDataAccountService()
    try {
      snapshot.opencode = service.list('opencode')
    } catch {
      // Optional unavailable evidence must not swallow another provider's committed change.
    }
  }
  return snapshot
}

export async function readRuntimeAccountsSnapshot(
  _services: RuntimeAccountServices,
  dataAccounts: () => Pick<AccountsSnapshot, 'opencode'>
): Promise<RuntimeAccountsStreamSnapshot> {
  return {
    snapshot: { ...dataAccounts() },
    generations: [0, 0],
    usageRevision: 0
  }
}
