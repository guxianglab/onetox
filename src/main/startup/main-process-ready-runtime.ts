import { readBrowserTabLiveRowFields } from '../browser/guest-lifecycle/manager/browser-tab-live-row-fields'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../shared/workspace-layout/layout-owner-switch'
import { app, nativeTheme, shell, webContents } from 'electron'
import type { AgentBrowserBridge } from '../browser/agent-browser/agent-browser-bridge'
import { setAgentBrowserBridgeRef } from '../ipc/browser/browser'
import { browserManager } from '../browser/guest-lifecycle/manager/browser-manager'
import { browserSessionRegistry } from '../browser/sessions/profiles/browser-session-registry'
import { configureBrowserClientPageAutomationRuntime } from '../browser/client-pages/execution/browser-client-page-automation-runtime'
import { mainProcessState as state } from './main-process-state'
import { initializeMainProcessObservers } from './main-process-observers'
import { runAfterFirstWindowShown } from './main-window/first-window-deferral'
import {
  composeDesktopCore,
  type DesktopCoreNative
} from '../core-desktop/desktop-core-composition'
import { createElectronRuntimeDesktopHostPorts } from '../host/electron-runtime-host-ports'
import type { Store } from '../persistence/loading-store/store'
import type { RuntimeDesktopWindowStatus } from '../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { windowHearsPty } from '../runtime/client/events/window-relay-guard'

function liveBrowserGuest(browserPageId: string): Electron.WebContents | null {
  const id = browserManager.getGuestWebContentsId(browserPageId)
  return id === null ? null : (webContents.fromId(id) ?? null)
}

function getDesktopWindowStatus(): RuntimeDesktopWindowStatus {
  const activation = state.desktopActivationGate
  if (!activation) {
    return 'available'
  }
  const value = activation.getState()
  return value === 'ready' ? 'openable' : value
}

function startThemeSettings(store: Store): void {
  nativeTheme.themeSource = store.getSettings().theme ?? 'system'
}

function desktopCoreNative(store: Store): DesktopCoreNative {
  return {
    isQuitting: () => state.isQuitting,
    isServeMode: () => state.isServeMode,
    servedOrcaProfileId: () => state.activeOrcaProfile?.profile.id,
    openExternal: (url) => shell.openExternal(url),
    startObservers: () => initializeMainProcessObservers(store),
    getWorkingAgentCount: () => state.agentAwakeService?.getWorkingAgentCount() ?? 0,
    desktopHost: createElectronRuntimeDesktopHostPorts({
      getDesktopWindowStatus,
      sendTerminalSideEffects: (batch) => {
        if (state.mainWindow && !state.mainWindow.isDestroyed() && windowHearsPty(batch.ptyId)) {
          state.mainWindow.webContents.send('pty:sideEffect', batch)
        }
      },
      attachBrowserHost: (runtime) => {
        browserManager.setBrowserGuestStateChangedListener((worktreeId) => {
          runtime.notifyMobileSessionTabsChanged(worktreeId)
        })
        // Main writes the rows of what it owns, so a window page's live fields reach them from here.
        browserManager.setWindowPageRowChangedListener(
          ORCA_LAYOUT_OWNER_IS_MAIN
            ? (worktreeId) => runtime.windowBrowserPageChanged(worktreeId)
            : null
        )
        runtime.setBrowserTabLiveRowReader((tabId, pageId) =>
          readBrowserTabLiveRowFields(browserManager, liveBrowserGuest, tabId, pageId)
        )
        browserManager.setOffscreenTabOpener(async (request) => {
          const { openOffscreenBrowserPageLink } =
            await import('../runtime/browser/commands/offscreen-browser-page-link')
          return openOffscreenBrowserPageLink(
            (params, caller) => runtime.browserTabCreate(params, caller),
            request
          )
        })
        browserManager.setServerPagePopupPresenter((popup) => {
          void runtime.showServerPagePopupToClient(popup).catch((error: unknown) => {
            console.warn('[browser] could not show a page popup to its client:', error)
          })
        })
        browserSessionRegistry.onProfilesChanged = () => runtime.notifyBrowserProfilesChanged()
      }
    }),
    createAgentBrowserBridge: async (onTabsChanged) => {
      const { AgentBrowserBridge: Ctor } =
        await import('../browser/agent-browser/agent-browser-bridge')
      const bridge: AgentBrowserBridge = new Ctor(browserManager, { onTabsChanged })
      state.agentBrowserBridge = bridge
      setAgentBrowserBridgeRef(bridge)
      return bridge
    },
    configureBrowserAutomation: (executeRpc) =>
      configureBrowserClientPageAutomationRuntime({
        browserManager,
        getAgentBrowserBridge: () => state.agentBrowserBridge,
        executeRpc
      }),
    afterFirstWindowShown: runAfterFirstWindowShown,
    startThemeAndSpeech: () => startThemeSettings(store)
  }
}

export async function initializeReadyRuntimeServices(): Promise<void> {
  const store = state.store
  if (!store) {
    throw new Error('Store must be initialized before ready services')
  }
  // Renderers fork from zygotes that exist already, so this must land before the first window.
  if (process.platform === 'linux') {
    const { refuseRealtimeSchedulingUnderZeroRtTime } =
      await import('./linux-runtime/linux-realtime-scheduling-guard')
    await refuseRealtimeSchedulingUnderZeroRtTime()
  }
  await composeDesktopCore(state.core, {
    store,
    paths: {
      userData: app.getPath('userData'),
      home: app.getPath('home'),
      isPackaged: app.isPackaged
    },
    native: desktopCoreNative(store),
    registerCleanup: (cleanup) => app.once('will-quit', cleanup)
  })
}
