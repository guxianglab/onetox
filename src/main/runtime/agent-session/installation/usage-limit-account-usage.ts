import {
  continuesAfterUsageLimit,
  lowerSwitchFloorForCut
} from '../../../../shared/native-chat/settings/native-chat-usage-limit-auto-continue'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { StructuredAgentSessionHostDeps } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host-types'

type AccountUsageReader = NonNullable<
  NonNullable<StructuredAgentSessionHostDeps['usageLimitAutoContinue']>['accountUsage']
>

type UsageRateLimitsReader = {
  usageReadingAccount(provider: string): { home: string; provenance: string } | null | undefined
  usageReading(provider: string): unknown
  requestUsageReading(provider: string, options?: { notWithinMs?: number }): unknown
  cachedAccountUsage(provider: string): unknown
} | null

type AccountSettings = Partial<
  Pick<
    GlobalSettings,
    | 'claudeManagedAccounts'
    | 'codexManagedAccounts'
    | 'nativeChatInheritShellEnvironment'
    | 'nativeChatShellEnvironmentVariables'
    | 'agentDefaultEnv'
    | 'httpProxyUrl'
    | 'httpProxyBypassRules'
  >
>

export type UsageLimitAccountSourceDeps = {
  rateLimits: UsageRateLimitsReader
  settings: () => AccountSettings
  shellEnvironment: () => Promise<NodeJS.ProcessEnv>
  shellEnvironmentRevision: () => number
  claudeLaunchEnv: (settings: AccountSettings) => Record<string, string>
  processEnvironment?: NodeJS.ProcessEnv
}

export function usageLimitAccountSources(_deps: UsageLimitAccountSourceDeps): {
  accountWitness: (provider: string) => string
  accountUsage: AccountUsageReader
} {
  return {
    accountWitness: () => '0',
    accountUsage: async () => undefined
  }
}

export function earliestOtherCoolingDownAccountResetAt(
  _provider: string,
  _settings: Pick<
    Partial<GlobalSettings>,
    'automaticAccountSwitching' | 'automaticAccountSwitchFloors' | 'accountCooldowns'
  >,
  _now: number
): number | undefined {
  return undefined
}

export function usageLimitAutoContinueSwitchDeps(
  settings: () => Pick<
    Partial<GlobalSettings>,
    | 'automaticAccountSwitching'
    | 'automaticAccountSwitchFloors'
    | 'accountCooldowns'
    | 'nativeChatAutoContinueAfterUsageLimit'
  >,
  updateSettings?: (patch: Partial<GlobalSettings>) => void
) {
  return {
    isEnabled: () => continuesAfterUsageLimit(settings()),
    isAutomaticAccountSwitchingOn: () => settings().automaticAccountSwitching === true,
    allowSwitchForCut: (provider: string | undefined, turnEndedAt?: number) => {
      const floors = provider
        ? lowerSwitchFloorForCut(provider, settings(), turnEndedAt)
        : undefined
      if (floors) {
        updateSettings?.({ automaticAccountSwitchFloors: floors })
      }
    },
    earliestSwitchResetAt: (
      _record: { provider: string },
      _now: number,
      _at?: number
    ): number | undefined => undefined
  }
}
