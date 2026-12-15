import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import { resolveLocalAccountRuntimeTarget } from '../../../../../../shared/agent-accounts/local-account-runtime'
import { getRendererAppPlatform } from '../../../../app-shell/platform/renderer-app-platform'
import { getIntlLocale, translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import {
  type LocalAccountRuntime,
  getHostRuntimeLabel
} from '../../../../lib/provider-accounts/account-runtime-label'

export function getSelectedAccountRuntime(
  settings: GlobalSettings,
  t: Translate = translate
): LocalAccountRuntime {
  // Display the concrete target behind persisted auto policy.
  const resolvedRuntime = resolveLocalAccountRuntimeTarget(settings, getRendererAppPlatform())
  if (resolvedRuntime.runtime === 'wsl') {
    return {
      runtime: 'wsl',
      label: t('auto.components.settings.AccountsPane.2358ac71d2', 'WSL default')
    }
  }
  return { runtime: 'host', label: getHostRuntimeLabel(t) }
}

export function formatAccountTimestamp(
  timestamp: number,
  intlLocale: string = getIntlLocale()
): string {
  return new Date(timestamp).toLocaleString(intlLocale, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

/** One secondary line from whichever account details are known. */
export function joinAccountDetails(parts: readonly (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(' · ')
}
