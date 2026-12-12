import type { HookListenerState } from './listener-state'

/** Keep claim-bearing caches aligned with clearPaneCacheState: stored rows and latches can assert state; prompt/tool/transcript caches only render it. */
export function paneHasStateClaims(state: HookListenerState, paneKey: string): boolean {
  return state.lastStatusByPaneKey.has(paneKey)
}
