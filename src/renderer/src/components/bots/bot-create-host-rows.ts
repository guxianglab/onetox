// How New bot's Computer list shows each host: its group, its right-side text, and its fix.
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { hostPlatformDisplayName } from '../../../../shared/execution-host/host-platform-label'
import { botCreateHostBlockedHint, type BotCreateHost } from './bot-create-hosts'

/** `reconnecting` is `reconnect` in progress. */
export type BotCreateHostAction = 'reconnect' | 'reconnecting'

export type BotCreateHostRow = {
  host: BotCreateHost
  group: 'ready' | 'unavailable'
  /** OS and other OneTox account. */
  meta: string | null
  /** Not-available rows: the fix, when there is one. */
  action: BotCreateHostAction | null
  /** Why it isn't available, for hover and screen readers. */
  hint: string | null
}

export type BotCreateHostRowsInput = {
  /** Hosts that were ready when the list opened; groups stay put while it is open. Null: now. */
  readyAtOpen: ReadonlySet<ExecutionHostId> | null
  reconnecting: ReadonlySet<string>
}

function hostAction(
  host: BotCreateHost,
  input: BotCreateHostRowsInput
): BotCreateHostAction | null {
  if (!host.environmentId || host.blocked !== 'offline') {
    return null
  }
  return input.reconnecting.has(host.environmentId) ? 'reconnecting' : 'reconnect'
}

/** Ready hosts first, then the rest, each in the order given. */
export function botCreateHostRows(
  hosts: readonly BotCreateHost[],
  input: BotCreateHostRowsInput,
  t: Translate = translate
): BotCreateHostRow[] {
  const rows = hosts.map((host): BotCreateHostRow => {
    const ready = input.readyAtOpen ? input.readyAtOpen.has(host.hostId) : !host.blocked
    if (host.blocked) {
      return {
        host,
        group: ready ? 'ready' : 'unavailable',
        meta: null,
        action: hostAction(host, input),
        hint: botCreateHostBlockedHint(host, t)
      }
    }
    return {
      host,
      group: ready ? 'ready' : 'unavailable',
      meta: hostPlatformDisplayName(host.platform) || null,
      action: null,
      hint: null
    }
  })
  return [
    ...rows.filter((row) => row.group === 'ready'),
    ...rows.filter((row) => row.group === 'unavailable')
  ]
}
