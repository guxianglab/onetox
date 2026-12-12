import type { AppState } from '../../store/types'

export function openNewWorkspaceFromShortcut(
  state: Pick<AppState, 'activeModal' | 'openModal'>
): void {
  if (state.activeModal === 'new-workspace-composer') {
    return
  }
  state.openModal('new-workspace-composer', { telemetrySource: 'shortcut' })
}
