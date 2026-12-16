// The computers New bot can make a bot on, and why the others can't yet.
import { useMemo, useState } from 'react'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { translateHostDisplayLabel } from '@/runtime/hosts/display/execution-host-label'
import { runtimeHostConnectionStateForEntry } from '@/runtime/hosts/connections/runtime-host-connection-state'
import { getRendererAppPlatform } from '@/app-shell/platform/renderer-app-platform'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { BOTS_CREATE_RUNTIME_CAPABILITY } from '../../../../shared/bot-runtime-capabilities'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { buildExecutionHostRegistry } from '../../../../shared/execution-host/execution-host-registry'
import { getHostDisplayLabelOverrides } from '../../../../shared/execution-host/host-setting-overrides'
import { lastVerifiedRuntimeStatus } from '../../../../shared/remote-runtime/host-status/runtime-host-status'
import { useBotCreateDefaultHost } from './bot-create-default-host'

export type BotCreateHostBlock = 'offline' | 'no-bots'

export type BotCreateHost = {
  hostId: ExecutionHostId
  label: string
  /** Why a bot can't be made there now; absent when it can. */
  blocked?: BotCreateHostBlock
  /** The paired server's environment; absent for this computer. */
  environmentId?: string
  /** Its OS, once known. */
  platform?: NodeJS.Platform | null
  /** The host keeps paths the Windows way; absent for this app's own, which knows its own. */
  windows?: boolean
}

export type BotCreateHostsInput = Pick<AppState, 'runtimeEnvironments'> & {
  runtimeStatusByEnvironmentId: RuntimeStatuses
  settings?: Pick<NonNullable<AppState['settings']>, 'hostSettingOverrides'> | null
  t?: Translate
}

/** Configured computers, with creation available locally and on bot-capable paired servers. */
export function botCreateHosts(input: BotCreateHostsInput): BotCreateHost[] {
  const registry = buildExecutionHostRegistry({
    repos: [],
    settings: null,
    hostSource: 'configured-only',
    runtimeEnvironments: input.runtimeEnvironments,
    hostLabelOverrides: getHostDisplayLabelOverrides(input.settings)
  })
  const labels = new Map(registry.map((host) => [host.id, host.label]))
  const runtimes = (input.runtimeEnvironments ?? []).map((environment): BotCreateHost => {
    const hostId = toRuntimeExecutionHostId(environment.id)
    const base = {
      hostId,
      label: labels.get(hostId) ?? environment.name,
      environmentId: environment.id
    }
    const entry = input.runtimeStatusByEnvironmentId?.get(environment.id)
    const connection = runtimeHostConnectionStateForEntry(entry)
    const status =
      connection === 'connected' || connection === 'workspace-window-closed'
        ? lastVerifiedRuntimeStatus(entry)
        : null
    if (!status) {
      return { ...base, blocked: 'offline' }
    }
    const platform = status.hostPlatform ?? null
    const windows = platform === 'win32'
    if (!status.capabilities?.includes(BOTS_CREATE_RUNTIME_CAPABILITY)) {
      return { ...base, platform, windows, blocked: 'no-bots' }
    }
    return { ...base, platform, windows }
  })
  return [
    {
      hostId: LOCAL_EXECUTION_HOST_ID,
      label: translateHostDisplayLabel(registry[0], input.t),
      platform: getRendererAppPlatform()
    },
    ...runtimes
  ]
}

/** Why a bot can't go on `host`. */
export function botCreateHostBlockedHint(
  host: BotCreateHost,
  t: Translate = translate
): string | null {
  if (host.blocked === 'offline') {
    return t('bots.new.hostUnreachable', 'Can’t reach {{host}}', { host: host.label })
  }
  if (host.blocked === 'no-bots') {
    return t('bots.new.hostNoBots', 'OneTox on {{host}} can’t run bots yet', { host: host.label })
  }
  return null
}

export type BotCreateHostChoice = {
  hosts: readonly BotCreateHost[]
  host: BotCreateHost
  setHostId: (hostId: ExecutionHostId) => void
  /** The owner's default host when it can't take a bot now, so this computer was picked instead. */
  defaultUnavailable: BotCreateHost | null
  /** The owner picked a different host from the starting default. */
  dirty?: boolean
  reset: () => void
}

/** Where a new bot goes: `initialHostId`, else the default host for new projects, until the owner
 *  picks another; `only` limits the list. */
export function useBotCreateHost(
  open: boolean,
  only?: readonly ExecutionHostId[],
  initialHostId?: ExecutionHostId,
  offerHost?: BotCreateHost
): BotCreateHostChoice {
  const runtimeEnvironments = useAppStore((s) => s.runtimeEnvironments)
  const runtimeStatusByEnvironmentId = useRuntimeStatusByEnvironmentId()
  const settings = useAppStore((s) => s.settings?.hostSettingOverrides)
  const onlyKey = only?.join('\n')
  const t = useTranslate()
  const hosts = useMemo(() => {
    const all = botCreateHosts({
      runtimeEnvironments,
      runtimeStatusByEnvironmentId,
      settings: { hostSettingOverrides: settings },
      t
    })
    const allowed = onlyKey?.split('\n')
    return allowed ? all.filter((host) => allowed.includes(host.hostId)) : all
  }, [runtimeEnvironments, runtimeStatusByEnvironmentId, settings, onlyKey, t])
  // Null follows the starting host: `initialHostId`, else the default one.
  const [picked, setHostId] = useState<ExecutionHostId | null>(null)
  const startHost = useBotCreateDefaultHost(hosts, open)
  const defaultHostId = initialHostId ?? startHost.hostId
  const hostId = picked ?? defaultHostId
  const host =
    hosts.find((entry) => entry.hostId === hostId) ??
    (offerHost ? { ...offerHost, hostId, blocked: 'offline' as const } : hosts[0])
  return {
    hosts,
    host,
    setHostId,
    defaultUnavailable: picked || initialHostId ? null : startHost.unavailable,
    dirty: picked !== null && picked !== defaultHostId,
    reset: () => {
      setHostId(null)
    }
  }
}
