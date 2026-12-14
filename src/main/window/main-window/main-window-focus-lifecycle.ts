import { ipcMain, type BrowserWindow } from 'electron'
import { installLazyEditableContextMenu } from '../editing/lazy-editable-context-menu'
import type { CreateMainWindowOptions, MainWindowLoadObserver } from './main-window-contracts'
import { browserRouteWebContentsRegistry } from '../../browser/routing/sessions/browser-route-session-runtime'
import {
  attachBrowserClientPageRenderer,
  retireBrowserClientPageRenderer
} from '../../browser/client-pages/renderer/browser-client-page-renderer-runtime'
import { registerRendererDocumentNavigation } from '../security/renderer-document-navigation'
import { setUnreadDockBadgeCount } from '../../dock/unread-badge'
import { createRendererCrashReloadGuard } from './renderer-crash-reload'

export type MainWindowFocusLifecycle = {
  dispose: () => void
  isFloatingPanelFocused: () => boolean
  isFloatingTerminalInputFocused: () => boolean
  isMarkdownEditorFocused: () => boolean
  isRendererProcessGone: () => boolean
  isShortcutRecorderFocused: () => boolean
  isTerminalInputFocused: () => boolean
  /** Renderer-recovery reloads are gone; system resume needs no window-side rearm. */
  notifySystemResume: () => void
}

export function installMainWindowFocusLifecycle(args: {
  isWindowClosing: () => boolean
  mainWindow: BrowserWindow
  opts?: CreateMainWindowOptions
  reloadMainWindow: (observer: MainWindowLoadObserver) => void
  rendererWebContentsId: number
}): MainWindowFocusLifecycle {
  const { isWindowClosing, mainWindow, opts, rendererWebContentsId } = args
  // Capture once: the BrowserWindow getter throws after close, but late IPC and webContents events can still arrive.
  const rendererWebContents = mainWindow.webContents
  // The deleted renderer-recovery chain's one kept behavior: one bounded local reload per crash.
  const crashReload = createRendererCrashReloadGuard({
    isWindowClosing,
    reloadMainWindow: () => args.reloadMainWindow({}),
    markReloadExpected: () =>
      opts?.onBeforeReload?.({ ignoreCache: false, webContentsId: rendererWebContentsId }),
    log: (message, details) => console.error(message, details)
  })
  // Mirror TipTap focus before main shortcut resolution so bare Cmd/Ctrl+B remains bold (docs/markdown-cmd-b-bold-design.md).
  let markdownEditorFocused = false
  let terminalInputFocused = false
  // Terminal-input focus selects keybinding context; panel focus is the broader routing owner.
  let floatingTerminalInputFocused = false
  let floatingPanelFocused = false
  let shortcutRecorderFocused = false

  const markdownFocusChannel = 'ui:setMarkdownEditorFocused'
  // Check sender and strict boolean so guests/malformed payloads cannot disable sidebar shortcuts.
  const onMarkdownEditorFocused = (event: Electron.IpcMainEvent, focused: unknown): void => {
    if (event.sender !== rendererWebContents) {
      return
    }
    markdownEditorFocused = focused === true
  }
  ipcMain.on(markdownFocusChannel, onMarkdownEditorFocused)
  const terminalInputFocusChannel = 'ui:setTerminalInputFocused'
  // Main resolves before renderer keydown; mirror xterm focus so Terminal-first leaves shell chords alone.
  const onTerminalInputFocused = (event: Electron.IpcMainEvent, focused: unknown): void => {
    if (event.sender !== rendererWebContents) {
      return
    }
    terminalInputFocused = focused === true
  }
  ipcMain.on(terminalInputFocusChannel, onTerminalInputFocused)
  // A titlebar drag never reaches the page, so tell it to release terminal focus (Cmd+= back to UI zoom).
  const onWillMove = (): void => {
    if (terminalInputFocused && !rendererWebContents.isDestroyed()) {
      rendererWebContents.send('window:will-move')
    }
  }
  mainWindow.on('will-move', onWillMove)
  const floatingFocusChannel = 'ui:setFloatingFocus'
  // Publish both focus bits atomically; terminal selects keybinding context and implies panel routing ownership.
  const onFloatingFocus = (event: Electron.IpcMainEvent, state: unknown): void => {
    if (event.sender !== rendererWebContents) {
      return
    }
    const payload = (state ?? {}) as { panelFocused?: unknown; terminalFocused?: unknown }
    const terminal = payload.terminalFocused === true
    floatingTerminalInputFocused = terminal
    // Re-assert the invariant defensively in case a sender ever emits panel=false with terminal=true.
    floatingPanelFocused = payload.panelFocused === true || terminal
  }
  ipcMain.on(floatingFocusChannel, onFloatingFocus)
  const shortcutRecorderFocusChannel = 'ui:setShortcutRecorderFocused'
  // Shortcut recording must receive the keys before main consumes their existing bindings.
  const onShortcutRecorderFocused = (event: Electron.IpcMainEvent, focused: unknown): void => {
    if (event.sender !== rendererWebContents) {
      return
    }
    shortcutRecorderFocused = focused === true
  }
  ipcMain.on(shortcutRecorderFocusChannel, onShortcutRecorderFocused)

  const editableContextMenu = installLazyEditableContextMenu(mainWindow, rendererWebContents)

  // Dead renderers cannot clear focus mirrors; reset carve-outs so later lifecycles retain app shortcuts.
  const resetAllFocus = (): void => {
    editableContextMenu.reset()
    markdownEditorFocused = false
    terminalInputFocused = false
    floatingTerminalInputFocused = false
    floatingPanelFocused = false
    shortcutRecorderFocused = false
  }
  let rendererProcessGone = false
  registerRendererDocumentNavigation(rendererWebContents, () => {
    const frame = rendererWebContents.mainFrame
    retireBrowserClientPageRenderer(rendererWebContents)
    resetAllFocus()
    return () => {
      if (
        rendererProcessGone ||
        rendererWebContents.isDestroyed() ||
        rendererWebContents.mainFrame !== frame
      ) {
        return
      }
      attachBrowserClientPageRenderer(rendererWebContents)
    }
  })
  rendererWebContents.on('render-process-gone', (_event, details) => {
    rendererProcessGone = true
    retireBrowserClientPageRenderer(rendererWebContents)
    browserRouteWebContentsRegistry.retireRenderer(rendererWebContentsId)
    resetAllFocus()
    // Why: the dead renderer can no longer correct the count; the reload sends it again.
    setUnreadDockBadgeCount(0)
    // macOS reports close teardown as renderer killed/SIGKILL; do not treat window-close noise as a crash.
    if (!isWindowClosing()) {
      opts?.onRendererProcessGone?.(details, rendererWebContentsId)
      console.error('[window] Renderer process gone; close confirmation will be bypassed', details)
      crashReload.onCrash(details, false)
    }
  })
  rendererWebContents.on('destroyed', () => {
    retireBrowserClientPageRenderer(rendererWebContents)
    resetAllFocus()
  })
  rendererWebContents.on('did-finish-load', () => {
    rendererProcessGone = false
    crashReload.onLoad()
    attachBrowserClientPageRenderer(rendererWebContents)
  })

  const dispose = (): void => {
    crashReload.dispose()
    resetAllFocus()
    editableContextMenu.dispose()
    ipcMain.removeListener(markdownFocusChannel, onMarkdownEditorFocused)
    ipcMain.removeListener(terminalInputFocusChannel, onTerminalInputFocused)
    mainWindow.removeListener('will-move', onWillMove)
    ipcMain.removeListener(floatingFocusChannel, onFloatingFocus)
    ipcMain.removeListener(shortcutRecorderFocusChannel, onShortcutRecorderFocused)
  }
  return {
    dispose,
    isFloatingPanelFocused: () => floatingPanelFocused,
    isFloatingTerminalInputFocused: () => floatingTerminalInputFocused,
    isMarkdownEditorFocused: () => markdownEditorFocused,
    isRendererProcessGone: () => rendererProcessGone,
    isShortcutRecorderFocused: () => shortcutRecorderFocused,
    isTerminalInputFocused: () => terminalInputFocused,
    notifySystemResume: () => {}
  }
}
