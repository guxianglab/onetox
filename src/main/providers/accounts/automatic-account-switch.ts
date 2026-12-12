import type { OrderedAccountProvider } from '../../../shared/agent-accounts/provider-account-order'
import type {
  AutomaticAccountSwitchSettings
} from '../../../shared/settings/host-owned-settings'
import type {
  AutomaticAccountSwitchCut,
  AutomaticAccountSwitchResult
} from './automatic-switch-adapter'

export { sameAutomaticSwitchSettings, type AccountSwitchSettings, type ManagedAccountLane }
export type { AutomaticAccountSwitchCut }
export type AutomaticAccountSwitchRequest = {
  provider: OrderedAccountProvider
  cuts: readonly AutomaticAccountSwitchCut[]
  isCurrent: (cut: AutomaticAccountSwitchCut) => boolean
  commitAtCut: <T>(cut: AutomaticAccountSwitchCut, run: () => Promise<T>) => Promise<T | undefined>
}
export type AccountSwitchStatePatch = Pick<
  AutomaticAccountSwitchSettings,
  'accountCooldowns' | 'automaticAccountSwitchHandledCuts'
>
