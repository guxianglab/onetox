import { hasAppEnvironment } from '../../../../shared/app-lifecycle/app-environment'
import { getManagedDataAccountService } from '../../../managed-data-accounts/service'
import type { AccountsSnapshot, RuntimeAccountServices } from './runtime-account-services'
import type { RuntimeAccountsStreamSnapshot } from './runtime-account-snapshot'

/** Republishes the account stream on data-account changes. */
export function subscribeRuntimeAccountChanges(
  _services: RuntimeAccountServices,
  snapshots: {
    stream: () => Promise<RuntimeAccountsStreamSnapshot>
    dataAccounts: () => Pick<AccountsSnapshot, 'opencode'>
  },
  listener: (snapshot: RuntimeAccountsStreamSnapshot) => void
): () => void {
  let active = true
  const publish = () => {
    if (!active) {
      return
    }
    void snapshots
      .stream()
      .then((read) => {
        if (active) {
          listener(read)
        }
      })
      .catch((error) => {
        console.warn('[accounts] Failed to publish account snapshot', error)
      })
  }
  const unsubscribeData = hasAppEnvironment()
    ? getManagedDataAccountService().onChanged(() => publish())
    : () => {}
  return () => {
    active = false
    unsubscribeData()
  }
}
