import React, { useCallback } from 'react'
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
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { reportNonGitFolderAdd } from './non-git-folder-confirmation'

const NonGitFolderDialog = React.memo(function NonGitFolderDialog() {
  const t = useTranslate()
  useUiLanguageRevision()
  const activeModal = useAppStore((s) => s.activeModal)
  const modalData = useAppStore((s) => s.modalData)
  const closeModal = useAppStore((s) => s.closeModal)
  const addNonGitFolder = useAppStore((s) => s.addNonGitFolder)
  const runtimeEnvironments = useAppStore((s) => s.runtimeEnvironments)

  const isOpen = activeModal === 'confirm-non-git-folder'
  const folderPath = typeof modalData.folderPath === 'string' ? modalData.folderPath : ''
  const runtimeEnvironmentId =
    typeof modalData.runtimeEnvironmentId === 'string' ? modalData.runtimeEnvironmentId : ''
  const displayName = typeof modalData.displayName === 'string' ? modalData.displayName.trim() : ''
  const runtimeEnvironmentName =
    runtimeEnvironmentId &&
    (runtimeEnvironments.find((environment) => environment.id === runtimeEnvironmentId)?.name ||
      runtimeEnvironmentId)
  const checkedHostDescription = runtimeEnvironmentName
    ? t(
        'auto.components.sidebar.NonGitFolderDialog.79fd02cf5f',
        'This path was checked on {{hostName}}.',
        { hostName: runtimeEnvironmentName }
      )
    : t('auto.components.sidebar.NonGitFolderDialog.8851b77327', 'This path was checked locally.')

  const handleConfirm = useCallback(() => {
    if (folderPath) {
      // Reported before closeModal, whose eviction would otherwise settle the waiting add as none.
      reportNonGitFolderAdd(
        modalData,
        addNonGitFolder(folderPath, {
          runtimeEnvironmentId: runtimeEnvironmentId || null,
          ...(displayName ? { displayName } : {})
        })
      )
    }
    closeModal()
  }, [
    addNonGitFolder,
    closeModal,
    displayName,
    folderPath,
    runtimeEnvironmentId,
    modalData
  ])

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        closeModal()
      }
    },
    [closeModal]
  )

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-sm sm:max-w-sm"
        showCloseButton={false}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="text-sm">
            {t('auto.components.sidebar.NonGitFolderDialog.e52454b7f6', 'Open as Folder')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t(
              'auto.components.sidebar.NonGitFolderDialog.8fba4b8cbb',
              "This folder isn't a Git repository. You'll have the editor, terminal, and search, but Git-based features won't be available."
            )}
            <span className="mt-2 block">{checkedHostDescription}</span>
          </DialogDescription>
        </DialogHeader>

        {folderPath && (
          <div className="rounded-md border border-border/70 bg-muted/35 px-3 py-2 text-xs">
            <div className="break-all text-muted-foreground">{folderPath}</div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            {t('auto.components.sidebar.NonGitFolderDialog.05b33a17a9', 'Cancel')}
          </Button>
          <Button onClick={handleConfirm}>
            {t('auto.components.sidebar.NonGitFolderDialog.e52454b7f6', 'Open as Folder')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
})

export default NonGitFolderDialog
