import { agentSessionAccountHomePath } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import { realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { normalizeRuntimePathForComparison } from '../../../../shared/file-access/cross-platform-path'
import { parseWslUncPath } from '../../../../shared/file-access/wsl-paths'
import { readPausedAccountIds } from '../../../../shared/settings/paused-accounts'
import { automaticAccountSwitchAfter } from '../../../../shared/settings/host-owned-settings'
import {
  continuesAfterUsageLimit,
  lowerSwitchFloorForCut
} from '../../../../shared/native-chat/settings/native-chat-usage-limit-auto-continue'
import { nativeChatShellEnvironmentPolicy } from '../../../../shared/native-chat/settings/native-chat-shell-environment'
import { createStructuredAgentEnvironmentResolvers } from '../environment/structured-agent-shell-environment'
import type { AccountSwitchSettings } from '../../../providers/accounts/automatic-account-switch'
import { hostSelectionId } from '../../../providers/accounts/host-account-mutation-queue'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { StructuredAgentSessionHostDeps } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host-types'

type AccountUsageReader = NonNullable<
  NonNullable<StructuredAgentSessionHostDeps['usageLimitAutoContinue']>['accountUsage']
>

/** The slice of the usage service these attributions read. The service's own module is gone with
 *  the Claude/Codex quota stack it served; only the shape the host still passes matters. */
type UsageRateLimitsReader = {
  usageReadingAccount(provider: string): { home: string; provenance: string } | null | undefined
  usageReading(provider: string): unknown
  requestUsageReading(provider: string, options?: { notWithinMs?: number }): unknown
  cachedAccountUsage(provider: string): unknown
} | null

/** Orca's managed account behind a reading; a different login in the same home changes it. Null
 *  for System Default, where nothing on main names the login a reading saw. */
function readingIdentity(
  provider: 'claude' | 'codex',
  reading: { home: string; provenance: string },
  settings: Partial<Pick<GlobalSettings, 'claudeManagedAccounts' | 'codexManagedAccounts'>>
): string | null {
  if (provider === 'claude') {
    const id = /^profile:([^:]+)$/.exec(reading.provenance)?.[1]
    const account = (settings.claudeManagedAccounts ?? []).find((candidate) => candidate.id === id)
    return account ? JSON.stringify([account.id, account.email, account.organizationUuid]) : null
  }
  const home = normalizeRuntimePathForComparison(reading.home)
  const account = (settings.codexManagedAccounts ?? []).find(
    (candidate) =>
      (candidate.managedHomeRuntime ?? 'host') === 'host' &&
      normalizeRuntimePathForComparison(candidate.managedHomePath) === home
  )
  return account ? JSON.stringify([account.id, account.email, account.providerAccountId]) : null
}

/** One comparable spelling per folder: `~`, dot segments and symlinks (`/var` → `/private/var`)
 *  name the same home. Comparison only; credential reads keep the raw spelling. Read afresh on
 *  each call, which the sweep makes once per account per pass, so a retargeted link is followed. */
async function canonicalHome(raw: string): Promise<string> {
  const expanded = /^~(?=$|[\\/])/.test(raw) ? join(homedir(), raw.slice(1)) : raw
  const absolute = resolve(expanded)
  return normalizeRuntimePathForComparison((await realpath(absolute).catch(() => null)) ?? absolute)
}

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

/** A source replaced, never mutated, when it changes; its identity is its version. */
type WitnessedSource = AccountSettings | { home: string; provenance: string }

export type UsageLimitAccountSourceDeps = {
  rateLimits: UsageRateLimitsReader
  /** Replaced, never mutated, on every write, so its identity names the settings it holds. */
  settings: () => AccountSettings
  /** The cached login-shell capture launches start from; never starts a shell. */
  shellEnvironment: () => Promise<NodeJS.ProcessEnv>
  /** Moves whenever that capture is replaced. */
  shellEnvironmentRevision: () => number
  /** The user's and the host account's Claude overlay, as a launch lays it over the base. */
  claudeLaunchEnv: (settings: AccountSettings) => Record<string, string>
  processEnvironment?: NodeJS.ProcessEnv
}

/** The account a chat would launch on and its polled usage, with a synchronous witness of every
 *  source that decides it: the settings snapshot, the cached shell capture, and the reading's
 *  source. An attribution counts only while the witness it was computed under still holds. */
export function usageLimitAccountSources(deps: UsageLimitAccountSourceDeps): {
  accountWitness: (provider: string) => string
  accountUsage: AccountUsageReader
} {
  const ids = new WeakMap<WitnessedSource, number>()
  let nextId = 0
  const idOf = (source: WitnessedSource | null | undefined): number => {
    if (!source) {
      return 0
    }
    let id = ids.get(source)
    if (id === undefined) {
      id = ++nextId
      ids.set(source, id)
    }
    return id
  }
  const readingSource = (provider: string) =>
    provider === 'claude' || provider === 'codex'
      ? deps.rateLimits?.usageReadingAccount(provider) ?? null
      : null
  return {
    accountWitness: (provider) =>
      `${idOf(deps.settings())}:${deps.shellEnvironmentRevision()}:${idOf(readingSource(provider))}`,
    accountUsage: async (provider, accountHome) => {
      const path = agentSessionAccountHomePath(accountHome)
      const service = deps.rateLimits
      if ((provider !== 'claude' && provider !== 'codex') || !path || !service) {
        return undefined
      }
      const settings = deps.settings()
      const reading = service.usageReadingAccount(provider)
      const home = await canonicalHome(path)
      const scope = JSON.stringify([home, 'subscription'])
      if (!reading) {
        // No reading has said where it was taken yet (a headless start polls nothing on its own).
        return {
          scope,
          bootstrap: (notWithinMs) =>
            service.requestUsageReading(provider, notWithinMs === undefined ? {} : { notWithinMs })
        }
      }
      if ((await canonicalHome(reading.home)) !== home) {
        return { scope }
      }
      const identity = readingIdentity(provider, reading, settings)
      return {
        scope,
        account: {
          key: JSON.stringify([home, identity]),
          // Only while the reading still comes from the source this attribution saw.
          read: () =>
            service.usageReadingAccount(provider) === reading
              ? service.usageReading(provider)
              : null,
          refresh: (notWithinMs) =>
            service.requestUsageReading(provider, notWithinMs === undefined ? {} : { notWithinMs })
        }
      }
    }
  }
}

/** When automatic switching is on and every other switchable account for `provider` is cooling down,
 *  returns the earliest cooldown end (> now); otherwise undefined. */
export function earliestOtherCoolingDownAccountResetAt(
  provider: string,
  settings: Partial<AccountSwitchSettings>,
  now: number
): number | undefined {
  if (settings.automaticAccountSwitching !== true) {
    return undefined
  }
  if (provider === 'claude' || provider === 'codex') {
    const activeId = hostSelectionId(provider, settings)
    const paused = readPausedAccountIds(settings, provider)
    const others = (
      (provider === 'claude' ? settings.claudeManagedAccounts : settings.codexManagedAccounts) ?? []
    ).filter(
      (a) =>
        a.id !== activeId &&
        !paused.has(a.id) &&
        ('managedAuthPath' in a ? a.managedAuthRuntime : a.managedHomeRuntime) !== 'wsl' &&
        !('managedHomePath' in a && parseWslUncPath(a.managedHomePath))
    )
    const cooldowns = settings.accountCooldowns?.[provider]
    const minUntil = <T>(items: readonly T[], resetFor: (item: T) => number | undefined) => {
      let earliest = items.length ? Number.POSITIVE_INFINITY : 0
      for (const item of items) {
        const until = resetFor(item)
        if (until === undefined) {
          return undefined
        }
        earliest = Math.min(earliest, until)
      }
      return earliest > 0 && Number.isFinite(earliest) ? earliest : undefined
    }
    return minUntil(others, (account) => {
      const cd = cooldowns?.[account.id]
      return cd !== undefined && Number.isFinite(cd) && cd > now ? cd : undefined
    })
  }
  return undefined
}

export function usageLimitAutoContinueSwitchDeps(
  settings: () => Partial<AccountSwitchSettings>,
  updateSettings?: (patch: Partial<GlobalSettings>) => void
) {
  const cache = new Map<string, { s: unknown; until: number; val?: number }>()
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
      record: { provider: string },
      now: number,
      at?: number
    ): number | undefined => {
      const [s, p] = [settings(), record.provider]
      if (
        s.automaticAccountSwitching !== true ||
        (p !== 'claude' && p !== 'codex') ||
        (at !== undefined && at <= automaticAccountSwitchAfter(s, p))
      ) {
        return undefined
      }
      const hit = cache.get(p)
      if (hit && hit.s === s && now < hit.until) {
        return hit.val
      }
      const val = earliestOtherCoolingDownAccountResetAt(p, s, now)
      cache.set(p, { s, until: Math.min(val ?? now + 10_000, now + 10_000), val })
      return val
    }
  }
}
