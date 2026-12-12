// New bot's Computer field: ready computers first, then the rest with their fix (Reconnect).
import React, { useState } from 'react'
import { ServerOff } from 'lucide-react'
import { noHostsMatchLabel } from '@/components/host-picker/host-picker-copy'
import RunTargetCombobox from '@/components/new-workspace/run-target/RunTargetCombobox'
import { openManageHostsSettings } from '@/components/new-workspace/type-ahead/manage-settings-navigation'
import type { RunTargetHostOption } from '@/components/new-workspace/run-target/run-target-options'
import { connectRuntimeHostAndReloadProjects } from '@/components/status-bar/host-connections/runtime-environment-explicit-connect'
import type { Translate } from '@/i18n/use-translate'
import { useTranslate } from '@/i18n/use-translate'
import { botCreateHostRows, type BotCreateHostAction } from './bot-create-host-rows'
import type { BotCreateHostChoice } from './bot-create-hosts'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

const OFFLINE = <ServerOff className="size-3.5 shrink-0 text-destructive" />

function actionLabel(action: BotCreateHostAction, t: Translate): string {
  switch (action) {
    case 'reconnect':
      return t('bots.new.hostReconnect', 'Reconnect')
    case 'reconnecting':
      return t('bots.new.hostReconnecting', 'Reconnecting…')
  }
}

export function BotComputerPicker({
  hostChoice,
  onManageHosts = openManageHostsSettings,
  errorId,
  disabled = false
}: {
  hostChoice: BotCreateHostChoice
  onManageHosts?: () => void
  errorId?: string
  disabled?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { host, hosts } = hostChoice
  const [readyAtOpen, setReadyAtOpen] = useState<ReadonlySet<ExecutionHostId> | null>(null)
  // Its rows are built from what is already known, closed too, so a key that opens it arms the row
  // it will show.
  const [reconnecting, setReconnecting] = useState<ReadonlySet<string>>(new Set())

  const reconnect = (environmentId: string): void => {
    setReconnecting((previous) => new Set(previous).add(environmentId))
    void connectRuntimeHostAndReloadProjects(environmentId).finally(() =>
      setReconnecting((previous) => {
        const next = new Set(previous)
        next.delete(environmentId)
        return next
      })
    )
  }

  const rows = botCreateHostRows(hosts, { readyAtOpen, reconnecting }, t)
  const options = rows.map((row): RunTargetHostOption => {
    const { host: rowHost, action } = row
    const environmentId = rowHost.environmentId
    const onSelect = !rowHost.blocked
      ? () => hostChoice.setHostId(rowHost.hostId)
      : action === 'reconnect' && environmentId
        ? () => reconnect(environmentId)
        : undefined
    return {
      id: rowHost.hostId,
      hostId: rowHost.hostId,
      label: rowHost.label,
      detail: action === 'reconnecting' ? actionLabel(action, t) : (row.meta ?? row.hint ?? ''),
      description: row.meta ? (row.hint ?? undefined) : undefined,
      group: row.group,
      available: !rowHost.blocked,
      icon: rowHost.blocked === 'offline' ? OFFLINE : undefined,
      onSelect,
      keepOpen: action === 'reconnect',
      trailing:
        action && action !== 'reconnecting'
          ? () => <span className="shrink-0 text-xs font-medium">{actionLabel(action, t)}</span>
          : undefined
    }
  })

  return (
    <RunTargetCombobox
      selectedHostId={host.hostId}
      fieldName={t('bots.new.computer', 'Host')}
      errorId={errorId}
      emptyMessage={noHostsMatchLabel(t)}
      onOpenChange={(open) =>
        setReadyAtOpen(
          open
            ? new Set(hosts.filter((entry) => !entry.blocked).map((entry) => entry.hostId))
            : null
        )
      }
      hostOptions={options}
      onManageHosts={onManageHosts}
      truncateMiddle
      disabled={disabled}
    />
  )
}
