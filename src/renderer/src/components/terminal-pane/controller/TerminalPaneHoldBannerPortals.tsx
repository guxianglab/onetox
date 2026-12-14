import { useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { NewerDaemonHoldBanner } from '../session-restore/newer-daemon/NewerDaemonHoldBanner'
import { WorkerAutoCloseBanner } from '../worker-lifetime/WorkerAutoCloseBanner'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../../shared/workspace-layout/layout-owner-switch'
import type { ManagedPane } from '@/lib/pane-manager/pane-manager-types'
import type { TerminalPaneController } from './use-terminal-pane-controller'

function PaneHoldBannerPortal({
  controller,
  pane
}: {
  controller: TerminalPaneController
  pane: Pick<ManagedPane, 'id' | 'leafId' | 'container'>
}): React.JSX.Element | null {
  const { isVisible, paneTransportsRef, savedLayout, tabId, worktreeId } = controller
  // The transport map is a ref the compiler must not read during render, so this pane's pty id
  // is mirrored into state from a layout effect: the same truth a render read saw, one commit
  // later, and settled before paint.
  const [ptyId, setPtyId] = useState<string | null>(null)
  useLayoutEffect(() => {
    setPtyId(
      paneTransportsRef.current.get(pane.id)?.getPtyId() ??
        savedLayout.ptyIdsByLeafId?.[pane.leafId] ??
        null
    )
  })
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
}

export function TerminalPaneHoldBannerPortals({
  controller
}: {
  controller: TerminalPaneController
}): React.JSX.Element {
  const { managedPanes } = controller
  return (
    <>
      {managedPanes.map((pane) => (
        <PaneHoldBannerPortal key={pane.id} controller={controller} pane={pane} />
      ))}
    </>
  )
}
