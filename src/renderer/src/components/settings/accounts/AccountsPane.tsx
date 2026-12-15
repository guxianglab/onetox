import { useRef } from 'react'
import { useAppStore } from '../../../store/index'
import { useTranslate } from '@/i18n/use-translate'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import {
  getAccountsLocationSearchEntries,
  getAccountsOpencodeSearchEntries
} from './accounts-search'
import { getAccountsDeepSeekSearchEntries } from './accounts-deepseek-search'
import { getRemoteAccountsPaneScope } from '../../provider-accounts/provider-account-scope'
import { ProviderHostScopeControl } from '../../provider-accounts/ProviderHostScopeControl'
import { SettingsSectionStack } from '../section-layout/SettingsSectionStack'
import { matchesSettingsSearch } from '../search/settings-search'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import type { AccountsPaneProps, AccountsPaneSectionModel } from './accounts-pane-types'
import { EMPTY_WSL_DISTROS, getSelectedAccountRuntime } from './scope/accounts-pane-runtime'
import { getRuntimeSentenceLabel } from '../../../lib/provider-accounts/account-runtime-label'
import { renderAccountsLocationSection } from './scope/accounts-pane-location-section'
import { renderOpenCodeAccountsSection } from './providers/accounts-pane-opencode-section'
import { DeepSeekAccountsSection } from './providers/accounts-pane-deepseek-section'
import { ManagedDataAccountsSection } from './providers/ManagedDataAccountsSection'
import {
  AutomaticAccountSwitchingSetting,
  useAutomaticAccountSwitching
} from './providers/AutomaticAccountSwitchingSetting'

export function AccountsPane({
  settings,
  updateSettings,
  updateSettingsOrThrow,
  hostScope,
  nativeAccounts = false,
  onAccountLocationChange,
  wslSupportedPlatform = false,
  wslAvailable = false,
  wslDistros = EMPTY_WSL_DISTROS,
  wslCapabilitiesLoading = false,
  accountOwnerPlatform = null,
  wslHostDistro = null
}: AccountsPaneProps): React.JSX.Element {
  const t = useTranslate()
  const searchQuery = useAppStore((s) => s.settingsSearchQuery)
  const recordFeatureInteraction = useAppStore((s) => s.recordFeatureInteraction)
  const runtimeEnvironments = useAppStore((s) => s.runtimeEnvironments)
  const recordedOpenCodeSettingEditsRef = useRef<Set<'cookie' | 'workspaceId' | 'apiKey'>>(
    new Set()
  )
  const localAccountRuntime = getSelectedAccountRuntime(
    nativeAccounts ? { ...settings, localAccountRuntime: 'host' } : settings,
    wslSupportedPlatform,
    wslAvailable,
    wslDistros,
    wslCapabilitiesLoading,
    wslHostDistro,
    t
  )
  // Route all account actions to the Settings-selected owner, independent of focused host (#7973).
  const accountOwner = hostScope.target
  const isRemoteAccountScope = accountOwner.kind === 'environment'
  const scopeEnvironmentId = runtimeTargetEnvironmentId(hostScope.target)
  // Late results belong to their original owner, not the newly shown host.
  const remoteServerName = isRemoteAccountScope
    ? (runtimeEnvironments.find((entry) => entry.id === scopeEnvironmentId)?.name ?? null)
    : null
  const remoteServerLabel = isRemoteAccountScope
    ? (remoteServerName ??
      t('auto.components.settings.AccountsPane.remoteServerFallback', 'the remote server'))
    : null
  const accountRuntime = isRemoteAccountScope
    ? { runtime: 'host' as const, label: remoteServerLabel ?? '' }
    : localAccountRuntime
  const accountRuntimeSentenceLabel = isRemoteAccountScope
    ? accountRuntime.label
    : getRuntimeSentenceLabel(accountRuntime)
  const localAccountRuntimeSentenceLabel = getRuntimeSentenceLabel(localAccountRuntime)
  // Reassure desktop users that remote scope did not delete local accounts (#8186); web clients cannot switch back to local accounts.
  const remoteAccountScopeNotice =
    isRemoteAccountScope && !isWebClientLocation() ? (
      <ProviderHostScopeControl
        labelPrefix={t('auto.components.settings.AccountsPane.accountScopePrefix', 'Account scope')}
        scope={getRemoteAccountsPaneScope(remoteServerName, t)}
        className="text-xs"
      />
    ) : null

  const automaticSwitching = useAutomaticAccountSwitching({
    available: !wslHostDistro,
    environmentId: scopeEnvironmentId,
    settings,
    updateSettingsOrThrow
  })

  const accountRuntimeUnavailable =
    accountRuntime.runtime === 'wsl' && !wslAvailable && !wslCapabilitiesLoading

  const recordOpenCodeSettingEdit = (field: 'cookie' | 'workspaceId' | 'apiKey'): void => {
    if (!recordedOpenCodeSettingEditsRef.current.has(field)) {
      recordedOpenCodeSettingEditsRef.current.add(field)
      recordFeatureInteraction('usage-tracking')
    }
  }

  const model: AccountsPaneSectionModel = {
    settings,
    accountOwner,
    updateSettings,
    updateSettingsOrThrow,
    onAccountLocationChange,
    searchQuery,
    recordFeatureInteraction,
    wslSupportedPlatform,
    wslAvailable,
    wslDistros,
    wslCapabilitiesLoading,
    localAccountRuntime,
    localAccountRuntimeSentenceLabel,
    isRemoteAccountScope,
    remoteServerName,
    remoteAccountScopeNotice,
    accountRuntime,
    accountRuntimeSentenceLabel,
    accountRuntimeUnavailable,
    accountVisibilityOptions: {
      remoteOwner: isRemoteAccountScope,
      ownerPlatform: accountOwnerPlatform
    },
    recordOpenCodeSettingEdit
  }
  const managedDataShown = !searchQuery || /opencode|account/i.test(searchQuery)
  const matches = (entries: ReturnType<typeof getAccountsLocationSearchEntries>): boolean =>
    matchesSettingsSearch(searchQuery, entries)
  const automaticSwitchLabel = t('accounts.automaticSwitch.title', 'Switch accounts automatically')
  const visibleSections = [
    automaticSwitching && matchesSettingsSearch(searchQuery, { title: automaticSwitchLabel }) ? (
      <AutomaticAccountSwitchingSetting
        key={`automatic-switch:${scopeEnvironmentId ?? 'local'}`}
        label={automaticSwitchLabel}
        switching={automaticSwitching}
      />
    ) : null,
    wslSupportedPlatform &&
    !isRemoteAccountScope &&
    !wslHostDistro &&
    matches(getAccountsLocationSearchEntries())
      ? renderAccountsLocationSection(model, t)
      : null,
    managedDataShown ? (
      <ManagedDataAccountsSection
        key={scopeEnvironmentId ?? 'local'}
        provider="opencode"
        target={accountOwner}
      />
    ) : null,
    matches(getAccountsOpencodeSearchEntries()) ? renderOpenCodeAccountsSection(model, t) : null,
    matches(getAccountsDeepSeekSearchEntries()) ? <DeepSeekAccountsSection key="deepseek" /> : null
  ]

  return (
    <div className="space-y-8">
      <SettingsSectionStack sections={visibleSections} />
    </div>
  )
}
