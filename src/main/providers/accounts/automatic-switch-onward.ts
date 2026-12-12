import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import {
  automaticAccountSwitchAfter,
  readAutomaticAccountSwitchHandledCuts,
  type AutomaticAccountSwitchProvider,
  type AutomaticAccountSwitchSettings
} from '../../../shared/settings/host-owned-settings'
import {
  usageLimitContinueIdentity,
  type HostUsageLimitCut
} from '../../native-chat/agent-session-wire/recovery/structured-agent-session-usage-limit-chain'
import { usageLimitCutLaunch } from '../../native-chat/agent-session-wire/recovery/structured-agent-session-usage-limit-relaunch'
import type { AutomaticSwitchAdapter, AutomaticSwitchProvider } from './automatic-switch-adapter'


export const automaticSwitchOutMarker = (cutId: string, accountId: string): string =>
  `${cutId}:out:${accountId}`

export const automaticSwitchStopMarker = (cutId: string): string => `${cutId}:stop`

export const countAutomaticSwitchOutMarkers = (handled: ReadonlySet<string>, cutId: string) =>
  [...handled].filter((entry) => entry.startsWith(`${cutId}:out:`)).length

export function isOnwardSwitchCutEligible(
  handled: ReadonlySet<string>,
  cutId: string,
  accountId: string,
  accountCount?: number
): boolean {
  const maxHops = accountCount === undefined ? 3 : Math.min(3, Math.max(0, accountCount - 1))
  return (
    handled.has(cutId) &&
    !handled.has(automaticSwitchStopMarker(cutId)) &&
    !handled.has(automaticSwitchOutMarker(cutId, accountId)) &&
    countAutomaticSwitchOutMarkers(handled, cutId) < maxHops
  )
}

export const resolveOnwardHostAccount = (
  settings: AutomaticAccountSwitchSettings,
  provider: AutomaticAccountSwitchProvider,
  selectedId: string | null | undefined,
  cutId: string,
  failedAccountId: string | undefined,
  accountCount?: number
): string | undefined =>
  selectedId &&
  (failedAccountId === undefined || failedAccountId === selectedId) &&
  isOnwardSwitchCutEligible(
    readAutomaticAccountSwitchHandledCuts(settings, provider),
    cutId,
    selectedId,
    accountCount
  )
    ? selectedId
    : undefined

export function isSignedOutContinueBlockedOnHost(
  settings: AutomaticAccountSwitchSettings,
  provider: AutomaticAccountSwitchProvider,
  selectedId: string | null | undefined,
  authAt: number,
  signedOutAt: number,
  failedAccountId: string | undefined,
  cutId: string
): boolean {
  if (selectedId === undefined) {
    return true
  }
  if (failedAccountId !== undefined) {
    return selectedId === failedAccountId && authAt <= signedOutAt
  }
  const handled = readAutomaticAccountSwitchHandledCuts(settings, provider)
  const after = automaticAccountSwitchAfter(settings, provider)
  return (
    authAt <= signedOutAt &&
    (!Number.isFinite(after) || after <= signedOutAt) &&
    !(
      selectedId &&
      countAutomaticSwitchOutMarkers(handled, cutId) > 0 &&
      !handled.has(automaticSwitchStopMarker(cutId)) &&
      !handled.has(automaticSwitchOutMarker(cutId, selectedId))
    )
  )
}

export const signedOutCutFence = (
  launchedFence: number | undefined,
  limited: { fence?: number; signedOut?: { fence?: number } }
): number | undefined =>
  limited.signedOut?.fence !== undefined &&
  launchedFence !== undefined &&
  launchedFence < limited.signedOut.fence
    ? limited.fence
    : (limited.signedOut?.fence ?? limited.fence)

export function isSignedOutReSignInMove(
  host: Parameters<typeof isSignedOutContinueAllowed>[0],
  id: string,
  launchedFence: number | undefined,
  limited: Omit<HostUsageLimitCut, 'chain'>
): boolean {
  return (
    limited.signedOut !== undefined &&
    launchedFence !== undefined &&
    limited.signedOut.fence !== limited.fence &&
    launchedFence === limited.signedOut.fence &&
    isSignedOutContinueAllowed(host, id, { ...limited, chain: 0 })
  )
}

export function isSignedOutContinueAllowed(
  host: {
    store: { getRecord: (id: string) => AgentSessionRecord | null }
    usageLimitAutoContinue?: {
      automaticSwitchAdapters?: ReadonlyMap<AutomaticSwitchProvider, AutomaticSwitchAdapter>
      launchAccountId?: (record: AgentSessionRecord) => string | undefined
    }
  },
  id: string,
  cut: HostUsageLimitCut
): boolean {
  if (!cut.signedOut) {
    return true
  }
  const record = host.store.getRecord(id)
  if (!record) {
    return false
  }
  const failedId = usageLimitCutLaunch(record.launchedAccount, cut.signedOut.fence).accountId
  const adapter = host.usageLimitAutoContinue?.automaticSwitchAdapters?.get(record.provider)
  if (adapter?.isSignedOutContinueBlocked) {
    return !adapter.isSignedOutContinueBlocked(
      record,
      cut.signedOut.at,
      failedId,
      `${id}:${usageLimitContinueIdentity(cut)}`
    )
  }
  const selectedId = host.usageLimitAutoContinue?.launchAccountId?.(record)
  return failedId === undefined || (selectedId !== undefined && selectedId !== failedId)
}
