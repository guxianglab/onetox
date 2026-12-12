import React, { useCallback, useState } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { DropdownMenu, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { AddRepoDialogEntryRequest } from '../dialog/add-repo-dialog-types'

const LazyAddProjectMenuOpenContent = lazyWithRetry(
  () =>
    import('./AddProjectMenuOpenContent').then((module) => ({
      default: module.AddProjectMenuOpenContent
    })),
  { reloadKey: 'add-project-menu-open-content' }
)

type AddProjectMenuProps = {
  children: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultHostId?: ExecutionHostId | null
  onOpenEntryRequest: (request: AddRepoDialogEntryRequest) => void
  onBeforeLaunchAction?: () => void
  onNavigateBack?: () => void
  onCloseAutoFocus?: (event: Event) => void
  autoFocusFirstItem?: boolean
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  tooltipLabel?: string
  tooltipSide?: 'top' | 'bottom'
  preserveWorkspaceBoardOpen?: boolean
  rowVariant?: 'default' | 'combobox'
}

export function AddProjectMenu({
  children,
  open: controlledOpen,
  onOpenChange,
  defaultHostId = null,
  onOpenEntryRequest,
  onBeforeLaunchAction,
  onNavigateBack,
  onCloseAutoFocus,
  autoFocusFirstItem = true,
  side = 'bottom',
  align = 'start',
  sideOffset = 6,
  tooltipLabel,
  tooltipSide = 'bottom',
  preserveWorkspaceBoardOpen = false,
  rowVariant = 'default'
}: AddProjectMenuProps): React.JSX.Element {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const open = controlledOpen ?? uncontrolledOpen

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) {
        setUncontrolledOpen(next)
      }
      onOpenChange?.(next)
    },
    [controlledOpen, onOpenChange]
  )

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={handleOpenChange}>
      {tooltipLabel ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side={tooltipSide} sideOffset={6}>
            {tooltipLabel}
          </TooltipContent>
        </Tooltip>
      ) : (
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      )}
      {open ? (
        <React.Suspense fallback={null}>
          <LazyAddProjectMenuOpenContent
            defaultHostId={defaultHostId}
            onOpenEntryRequest={onOpenEntryRequest}
            onBeforeLaunchAction={onBeforeLaunchAction}
            onNavigateBack={onNavigateBack}
            onCloseAutoFocus={onCloseAutoFocus}
            onCloseMenu={() => handleOpenChange(false)}
            autoFocusFirstItem={autoFocusFirstItem}
            side={side}
            align={align}
            sideOffset={sideOffset}
            preserveWorkspaceBoardOpen={preserveWorkspaceBoardOpen}
            rowVariant={rowVariant}
          />
        </React.Suspense>
      ) : null}
    </DropdownMenu>
  )
}
