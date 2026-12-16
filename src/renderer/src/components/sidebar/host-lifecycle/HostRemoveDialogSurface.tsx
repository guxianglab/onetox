import React from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store/index'
import { useTranslate } from '@/i18n/use-translate'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

export type HostRemoveDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  hostId: ExecutionHostId
  label: string
  /** Runtime removal needs server-pane context, so the dialog only deep-links there. */
  target: { kind: 'runtime'; environmentId: string }
  /** Opened from a menu item there is no dialog trigger to refocus; the caller names one. */
  onCloseAutoFocus?: (event: Event) => void
}

export function HostRemoveDialog(props: HostRemoveDialogProps): React.JSX.Element {
  const onOpenChange = (open: boolean): void => {
    props.onOpenChange(open)
  }
  return (
    <Dialog open={props.open} onOpenChange={onOpenChange}>
      <DialogContent
        surface="security"
        className="sm:max-w-md"
        onCloseAutoFocus={props.onCloseAutoFocus}
      >
        <HostRemoveDialogBody {...props} onOpenChange={onOpenChange} />
      </DialogContent>
    </Dialog>
  )
}

function HostRemoveDialogBody({
  onOpenChange,
  label,
  target
}: HostRemoveDialogProps): React.JSX.Element {
  const t = useTranslate()

  // Reuse server Settings' active-host switching and error handling through a preselected deep link.
  const handleRemoveRuntime = (): void => {
    const state = useAppStore.getState()
    state.openSettingsTarget({ pane: 'servers', repoId: null, sectionId: target.environmentId })
    state.openSettingsPage()
    onOpenChange(false)
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {t('auto.components.sidebar.HostRemoveDialog.3c4d5e6f7a', 'Remove {{value0}}?', {
            value0: label
          })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'auto.components.sidebar.HostRemoveDialog.4d5e6f7a8b',
            'This opens the OneTox servers settings where you can remove this server.'
          )}
        </DialogDescription>
      </DialogHeader>

      <DialogFooter className="gap-2 sm:gap-2">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t('auto.components.sidebar.HostRemoveDialog.6f7a8b9c0d', 'Cancel')}
        </Button>
        <Button type="button" variant="destructive" onClick={handleRemoveRuntime}>
          {t('auto.components.sidebar.HostRemoveDialog.7a8b9c0d1e', 'Open settings')}
        </Button>
      </DialogFooter>
    </>
  )
}
