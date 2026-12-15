import type { TerminalLayoutSnapshot } from '../../../../../shared/workspace-layout/terminal-tab-types'
import { useAppStore } from '@/store/index'

export type HostTerminalScrollbackTabState = {
  layout: TerminalLayoutSnapshot | undefined
  localOnly: Record<string, string> | undefined
}

export type TerminalScrollbackReadDeps = {
  getTabState: (tabId: string) => HostTerminalScrollbackTabState
  readLocalSnapshot: (ref: string) => Promise<string | null>
  storeLocalOnly: (tabId: string, buffersByLeafId: Record<string, string>) => void
}

export const defaultDeps: TerminalScrollbackReadDeps = {
  getTabState: (tabId) => {
    const state = useAppStore.getState()
    return {
      layout: state.terminalLayoutsByTabId[tabId],
      localOnly: state.localOnlyScrollbackByTabId[tabId]
    }
  },
  readLocalSnapshot: (ref) => window.api.session.readTerminalScrollback({ ref }),
  storeLocalOnly: (tabId, buffersByLeafId) =>
    useAppStore.getState().setTabLocalOnlyScrollback(tabId, buffersByLeafId)
}

export type LocalScrollbackSnapshots = Record<string, { ref: string; buffer: string }>
