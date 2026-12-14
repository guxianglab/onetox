import { announceRestoredPortForwardMoves } from '../../../lib/workspace-ports/server-port-forward-open'

/** Main holds restored forward moves until a window takes them; a late window must still be told. */
export function registerRuntimePortForwardsIpcBridge(unsubs: (() => void)[]): void {
  const api = window.api.runtimeEnvironments.portForwards
  if (!api) {
    return
  }
  const announceMoves = (): void => {
    void api
      .takeRestoredMoves()
      .then(announceRestoredPortForwardMoves)
      .catch((error) => console.error('Failed to read moved server port forwards:', error))
  }
  unsubs.push(
    api.onChanged(({ movesPending }) => {
      if (movesPending) {
        announceMoves()
      }
    })
  )
  announceMoves()
}
