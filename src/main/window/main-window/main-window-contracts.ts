import type { KeybindingOverrides } from '../../../shared/keybindings/types'

/** Per-load outcome from Electron's load promise, which is scoped to that one load unlike `did-finish-load`. */
export type MainWindowLoadObserver = {
  onLoaded?: () => void
  onError?: (error: Error) => void
}

export type MainWindowOpenOptions = Pick<
  CreateMainWindowOptions,
  'revealOnDidFinishLoad' | 'revealInBackground'
> & { loadObserver?: MainWindowLoadObserver }

export type CreateMainWindowOptions = {
  /** Returns true when a manual app.quit() (Cmd+Q) is in progress, so the renderer skips the running-process confirm dialog. */
  getIsQuitting?: () => boolean
  /** Clear the quit latch if renderer beforeunload vetoes app.quit. */
  onQuitAborted?: () => void
  /** Renderer death is logged by the window itself; hosts hook in only for extra diagnostics. */
  onRendererProcessGone?: (
    details: Electron.RenderProcessGoneDetails,
    webContentsId: number
  ) => void
  /** Defer renderer load until IPC handlers are registered, or eager renderer calls race into missing channels. */
  deferLoad?: boolean
  /** Reveal after load instead of first paint when startup must show the shell before slower renderer work. */
  revealOnDidFinishLoad?: boolean
  /** Show without taking the foreground: `orca open` asked, not the user. */
  revealInBackground?: boolean
  title?: string
  getKeybindings?: () => KeybindingOverrides | undefined
  /** Published with the `getKeybindings` map; absent = floating chords stay with the page. */
  getFloatingWorkspaceShortcutsActive?: () => boolean
  onBeforeReload?: (options: { ignoreCache: boolean; webContentsId: number }) => void
}
