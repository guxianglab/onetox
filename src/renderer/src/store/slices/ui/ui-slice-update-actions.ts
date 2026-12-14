import type { UISlice, UISliceGet, UISliceSet } from './ui-slice-contract'
import {
  DEFAULT_BROWSER_PAGE_ZOOM_LEVEL,
  normalizeBrowserPageZoomLevel
} from '../../../../../shared/browser/site-settings/browser-page-zoom'
import { normalizeKagiSessionLink } from '../../../../../shared/browser/navigation/browser-url'
import { DEFAULT_BROWSER_DEVTOOLS_DOCK_LAYOUT } from '../../../../../shared/browser/devtools/browser-devtools-dock'
import {
  DEFAULT_BROWSER_EXTENSION_SIDE_PANEL_WIDTH,
  normalizeBrowserExtensionSidePanelWidth
} from '../../../../../shared/browser/extensions/browser-extension-side-panel-types'
export function createUiUpdateActions(set: UISliceSet, get: UISliceGet): Partial<UISlice> {
  return {
    dismissedUnexpectedSignoutVersion: null,
    unexpectedSignoutDismissedVersions: [],
    dismissUnexpectedSignoutCard: (version) => {
      if (get().unexpectedSignoutDismissedVersions.includes(version)) {
        return
      }
      set({
        dismissedUnexpectedSignoutVersion: version,
        unexpectedSignoutDismissedVersions: [...get().unexpectedSignoutDismissedVersions, version]
      })
      void window.api.ui.set({ dismissedUnexpectedSignoutVersion: version }).catch(console.error)
    },
    osc52ClipboardDefaultOnNoticePending: false,
    clearOsc52ClipboardDefaultOnNotice: () => {
      // Clear locally before persisting to prevent repeat toasts on failure; next launch may re-arm the notice.
      set({ osc52ClipboardDefaultOnNoticePending: false })
      void window.api.ui.set({ osc52ClipboardDefaultOnNoticePending: false }).catch(console.error)
    },
    isFullScreen: false,
    setIsFullScreen: (v) => set({ isFullScreen: v }),
    browserDefaultUrl: null,
    setBrowserDefaultUrl: (url) => {
      void window.api.ui.set({ browserDefaultUrl: url }).catch(console.error)
      set({ browserDefaultUrl: url })
    },
    browserDefaultSearchEngine: null,
    setBrowserDefaultSearchEngine: (engine) => {
      void window.api.ui.set({ browserDefaultSearchEngine: engine }).catch(console.error)
      set({ browserDefaultSearchEngine: engine })
    },
    browserDefaultZoomLevel: DEFAULT_BROWSER_PAGE_ZOOM_LEVEL,
    setBrowserDefaultZoomLevel: (level) => {
      const normalized = normalizeBrowserPageZoomLevel(level)
      void window.api.ui.set({ browserDefaultZoomLevel: normalized }).catch(console.error)
      set({ browserDefaultZoomLevel: normalized })
    },
    browserKagiSessionLink: null,
    setBrowserKagiSessionLink: (link) => {
      const normalized = link ? normalizeKagiSessionLink(link) : null
      void window.api.ui.set({ browserKagiSessionLink: normalized }).catch(console.error)
      set({ browserKagiSessionLink: normalized })
    },
    browserDevToolsDock: DEFAULT_BROWSER_DEVTOOLS_DOCK_LAYOUT,
    setBrowserDevToolsDock: (layout) => {
      void window.api.ui.set({ browserDevToolsDock: layout }).catch(console.error)
      set({ browserDevToolsDock: layout })
    },
    browserExtensionSidePanelWidth: DEFAULT_BROWSER_EXTENSION_SIDE_PANEL_WIDTH,
    setBrowserExtensionSidePanelWidth: (width) => {
      const normalized = normalizeBrowserExtensionSidePanelWidth(width)
      void window.api.ui.set({ browserExtensionSidePanelWidth: normalized }).catch(console.error)
      set({ browserExtensionSidePanelWidth: normalized })
    }
  }
}
