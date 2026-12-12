import { createPortal } from 'react-dom'
import { NewerDaemonHoldBanner } from '../session-restore/newer-daemon/NewerDaemonHoldBanner'
import { WorkerAutoCloseBanner } from '../worker-lifetime/WorkerAutoCloseBanner'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../shared/workspace-layout/layout-owner-switch'
import type { TerminalPaneController } from './use-terminal-pane-controller'

export function TerminalPaneHoldBannerPortals({
  controller
}: {
  controller: TerminalPaneController
}): React.JSX.Element {
  const { isVisible, managedPanes, paneTransportsRef, savedLayout, tabId, worktreeId } = controller
  return (
    <>
      {managedPanes.map((pane) => {
        // Why the saved fallback: a restored pane's transport has no pty id until it reattaches.
        const ptyId =
          paneTransportsRef.current.get(pane.id)?.getPtyId() ??
          savedLayout.ptyIdsByLeafId?.[pane.leafId]
        const holdBanner = (
          <NewerDaemonHoldBanner
            key={`newer-daemon-hold-${pane.id}`}
            tabId={tabId}
            leafId={pane.leafId}
          />
        )
        if (!ptyId) {
          // Switch point: a server's held pane has no terminal handle to bind until it reopens.
          return ORCA_LAYOUT_OWNER_IS_MAIN
            ? createPortal(holdBanner, pane.container, `pane-banner-${pane.id}`)
            : null
        }
        return createPortal(
          <>
            <WorkerAutoCloseBanner
              key={`worker-auto-close-${pane.id}`}
              tabId={tabId}
              leafId={pane.leafId}
              worktreeId={worktreeId}
              isVisible={isVisible}
            />
            {holdBanner}
          </>,
          pane.container,
          `pane-banner-${pane.id}`
        )
      })}
    </>
  )
}
