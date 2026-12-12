import { usePaneProcessRestart } from '../process-exit/use-pane-process-restart'
import { useExitedPaneActions } from '../process-exit/use-exited-pane-actions'
import { useSavedPanePtyBindings } from '../layout/ownership/use-saved-pane-pty-bindings'

import type { TerminalPaneCloseController } from '../layout/close/use-terminal-pane-close-actions'

export function useTerminalPaneProcessExitActions(controller: TerminalPaneCloseController) {
  const {
    clearExitedPanePtyLayoutBinding,
    clearRuntimePaneTitle,
    clearTabPtyId,
    cwd,
    dispatchNotification,
    executeClosePane,
    initialLayoutRef,
    isActiveRef,
    isVisibleRef,
    markTerminalBell,
    handlePaneProcessDied,
    managerRef,
    onAgentExitedRef,
    onPtyErrorClearedRef,
    onPtyErrorRef,
    onPtyExitRef,
    onPtyRecoveryStateRef,
    paneKittyKeyboardModesRef,
    paneLastThemeModeRef,
    paneMode2031Ref,
    panePtyBindingsRef,
    paneTransportsRef,
    replayingPanesRef,
    savedLayout,
    setCacheTimerStartedAt,
    setPaneProcessExitsByPaneId,
    setRuntimePaneTitle,
    setTerminalError,
    setTerminalErrorsByPaneId,
    showRestoredSessionBanner,
    suppressPtyExit,
    syncPanePtyLayoutBinding,
    tabId,
    updateTabPtyId,
    updateTabTitle,
    worktreeId
  } = controller

  const { handleRestartPane } = usePaneProcessRestart({
    clearExitedPanePtyLayoutBinding,
    clearRuntimePaneTitle,
    clearTabPtyId,
    cwd,
    dispatchNotification,
    initialLayoutRef,
    isActiveRef,
    isVisibleRef,
    markTerminalBell,
    handlePaneProcessDied,
    managerRef,
    onAgentExitedRef,
    onPtyErrorClearedRef,
    onPtyErrorRef,
    onPtyExitRef,
    onPtyRecoveryStateRef,
    paneKittyKeyboardModesRef,
    paneLastThemeModeRef,
    paneMode2031Ref,
    panePtyBindingsRef,
    paneTransportsRef,
    replayingPanesRef,
    setCacheTimerStartedAt,
    setRuntimePaneTitle,
    setTerminalError,
    setTerminalErrorsByPaneId,
    showRestoredSessionBanner,
    suppressPtyExit,
    syncPanePtyLayoutBinding,
    tabId,
    updateTabPtyId,
    updateTabTitle,
    worktreeId
  })

  const { handleRestartExitedPane, handleCloseExitedPane } = useExitedPaneActions({
    executeClosePane,
    setPaneProcessExitsByPaneId,
    handleRestartPane
  })

  // Why: the retained layout effect rebinds saved pty ids to remounted pane containers.
  useSavedPanePtyBindings({
    managerRef,
    paneTransportsRef,
    savedLayout,
    tabId
  })

  return { handleRestartExitedPane, handleCloseExitedPane }
}

export type TerminalPaneProcessExitController = ReturnType<typeof useTerminalPaneProcessExitActions>
