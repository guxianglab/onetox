import React, { useMemo } from 'react'
import { ChevronRight, Circle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { HostListOverflowNote } from '@/components/host-picker/HostListOverflowNote'
import { HostListSearchField } from '@/components/host-picker/HostListSearchField'
import { useBoundedHostRows } from '@/components/host-picker/use-bounded-host-rows'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { sidebarHostDisplayLabel } from '../../worktree-list/controls/sidebar-host-options'
import {
  canConnectAddRepoHost,
  canSelectAddRepoHost
} from '../host-selection/add-repo-host-availability'
import { getAddRepoHostStatusDetail } from '../host-selection/add-repo-host-status-detail'
import type { useAddRepoHostSelection } from '../host-selection/use-add-repo-host-selection'
import { ADD_PROJECT_MENU_ATTRIBUTE, isWithinAddProjectMenu } from './add-project-menu-dom'

export { ADD_PROJECT_MENU_ATTRIBUTE, isWithinAddProjectMenu }

type AddProjectHostSubmenuProps = {
  hostSelection: ReturnType<typeof useAddRepoHostSelection>
  subOpen: boolean
  onSubOpenChange: (open: boolean) => void
  onHostPicked?: () => void
  preserveWorkspaceBoardOpen?: boolean
}

export function AddProjectHostSubmenu({
  hostSelection,
  subOpen,
  onSubOpenChange,
  onHostPicked,
  preserveWorkspaceBoardOpen = false
}: AddProjectHostSubmenuProps): React.JSX.Element | null {
  const t = useTranslate()

  const searchableItems = useMemo(
    () =>
      hostSelection.hostOptions.map((item) => ({
        ...item,
        searchText: sidebarHostDisplayLabel(item, t)
      })),
    [hostSelection.hostOptions, t]
  )
  const rows = useBoundedHostRows(
    searchableItems,
    new Set(hostSelection.displayedHostId ? [hostSelection.displayedHostId] : [])
  )

  const selectedHost =
    hostSelection.hostOptions.find((item) => item.id === hostSelection.displayedHostId) ??
    hostSelection.hostOptions[0]
  if (!selectedHost) {
    return null
  }

  const triggerLabel = sidebarHostDisplayLabel(selectedHost, t)

  const handleSelectHost = (hostId: ExecutionHostId, disabled: boolean): void => {
    if (disabled) {
      return
    }
    void hostSelection.handleSelectAddProjectHost(hostId).then((didSelect) => {
      if (didSelect) {
        onSubOpenChange(false)
        onHostPicked?.()
      }
    })
  }

  return (
    <DropdownMenuSub
      open={subOpen}
      onOpenChange={(next) => {
        onSubOpenChange(next)
      }}
    >
      <DropdownMenuSubTrigger
        variant="header-chip"
        hideChevron
        aria-label={t(
          'auto.components.sidebar.AddProjectMenu.changeProjectHost',
          'Project host: {{host}}',
          {
            host: triggerLabel
          }
        )}
      >
        <span className="min-w-0 truncate">{triggerLabel}</span>
        <ChevronRight className="size-3 shrink-0 text-current opacity-75" />
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent
        sideOffset={8}
        alignOffset={-4}
        scrollable
        className="w-64"
        data-add-project-menu=""
        data-workspace-board-preserve-open={preserveWorkspaceBoardOpen ? '' : undefined}
      >
        <DropdownMenuLabel>
          {t('auto.components.sidebar.AddProjectMenu.projectHost', 'Project host')}
        </DropdownMenuLabel>
        {rows.searchable ? (
          <HostListSearchField value={rows.query} onChange={rows.setQuery} inMenu />
        ) : null}
        {rows.shown.map((row) => {
          const selected = row.id === hostSelection.displayedHostId
          const disabled = !canSelectAddRepoHost(row)
          const canConnectHost = canConnectAddRepoHost(row)
          const canInteract = !disabled || canConnectHost
          const isConnecting = row.health === 'connecting'
          return (
            <DropdownMenuItem
              key={row.id}
              disabled={!canInteract}
              onSelect={(event) => {
                // Keep the parent Add project menu open when switching hosts so the user can pick an action next.
                event.preventDefault()
                handleSelectHost(row.id, disabled)
              }}
            >
              <span className="flex w-full min-w-0 items-start gap-2 py-0.5">
                <span className="mt-1 flex size-3.5 shrink-0 items-center justify-center">
                  {selected ? <Circle className="size-2 fill-current text-foreground" /> : null}
                </span>
                <span className={cn('min-w-0 flex-1', disabled && canInteract && 'opacity-60')}>
                  <span className="block truncate text-[13px] leading-4 font-normal text-foreground">
                    {sidebarHostDisplayLabel(row, t)}
                  </span>
                  <span
                    className="mt-0.5 block truncate text-[11px] leading-4 text-muted-foreground"
                    title={row.failureReason}
                  >
                    {getAddRepoHostStatusDetail(row, t)}
                  </span>
                </span>
                {canConnectHost ? (
                  <Button
                    type="button"
                    variant="link"
                    size="xs"
                    className="ml-1 h-auto shrink-0 justify-end self-center"
                    disabled={isConnecting}
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      void hostSelection.handleConnectAddProjectHost(row.id).then((connected) => {
                        if (connected) {
                          onSubOpenChange(false)
                          onHostPicked?.()
                        }
                      })
                    }}
                  >
                    {isConnecting ? <Loader2 className="size-3 animate-spin" /> : null}
                    {isConnecting
                      ? t('auto.components.sidebar.AddRepoHostSelector.connecting', 'Connecting')
                      : t('auto.components.sidebar.AddRepoHostSelector.connect', 'Connect')}
                  </Button>
                ) : null}
              </span>
            </DropdownMenuItem>
          )
        })}
        <HostListOverflowNote hiddenCount={rows.hiddenCount} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
