import { Suspense, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import type { PtyTransport } from '../../pty-transport-types'
import {
  useManagedPairingRefusedEnvironmentId,
  useManagedServerReplaced
} from './use-managed-pairing-refused'
import { CalmRemoteRuntimeReconnectBanner } from './TerminalRemoteRuntimeReconnectBanner'
import { useRetryingOutageEnvironmentId } from '../../recovery/server-outage/remote-server-outage'
import { useWorkspaceRuntimeEnvironmentId } from '../../../../../lib/workspace/ownership/workspace-runtime-environment'
import {
  usePublishRemoteServerNoticeShowing,
  useRemoteServerNoticeClaim
} from '../../recovery/server-outage/remote-server-notice-claims'
import { useCalmStatusReveal } from '@/runtime/hosts/connections/use-calm-status-reveal'
import { useAppStore } from '@/store/index'
import type { TerminalPaneController } from '../../../controller/use-terminal-pane-controller'

const RemoteServerOutageNotice = lazy(() =>
  import('../../recovery/server-outage/RemoteServerOutageNotice').then((module) => ({
    default: module.RemoteServerOutageNotice
  }))
)

/** Reconnect connects first a server that refused pairing, signs in hosts awaiting credentials,
 *  or otherwise retries the pane. */
export function createPaneRecoveryReconnect(
  getTransport: () => PtyTransport | undefined,
  connectFirstEnvironmentId: string | null,
  awaitingSignIn = false
): () => void {
  return () => {
    const retry = (): void => {
      getTransport()?.retryRecovery?.()
    }
    // Why connect first: it pairs again, or makes the user's connect, which a pane retry alone does not.
    if (connectFirstEnvironmentId) {
      void window.api.runtimeEnvironments
        .connect({ selector: connectFirstEnvironmentId })
        .catch(() => undefined)
        .finally(retry)
      return
    }
    const signInEnvironmentId = awaitingSignIn ? getTransport()?.getRuntimeEnvironmentId?.() : null
    if (signInEnvironmentId) {
      // Do not retry rejected sign-in into another prompt; successful control-ready revival starts the pane.
      void window.api.runtimeEnvironments
        .connect({ selector: signInEnvironmentId })
        .then((response) => {
          if (response.ok) {
            retry()
          }
        })
        .catch(() => undefined)
      return
    }
    retry()
  }
}

export function TerminalPaneRecoveryPortals({
  controller
}: {
  controller: TerminalPaneController
}): React.JSX.Element | null {
  const { managedPanes, paneTransportsRef, ptyRecoveryStatesByPaneId, showSshReconnectOverlay } =
    controller
  const pairingRefusedEnvironmentId = useManagedPairingRefusedEnvironmentId(controller.worktreeId)
  const serverReplaced = useManagedServerReplaced(pairingRefusedEnvironmentId)
  // Why Settings, not Connect: SSH access alone can't pair with the host's new server key.
  const openReplacedServerSettings = useCallback(() => {
    if (!pairingRefusedEnvironmentId) {
      return
    }
    const state = useAppStore.getState()
    state.openSettingsTarget({
      pane: 'servers',
      repoId: null,
      sectionId: pairingRefusedEnvironmentId
    })
    state.openSettingsPage()
  }, [pairingRefusedEnvironmentId])
  const ownerEnvironmentId = useWorkspaceRuntimeEnvironmentId(controller.worktreeId)
  const retryingOutageEnvironmentId = useRetryingOutageEnvironmentId(controller.worktreeId)
  const isolated = controller.isolatedPaneKey !== null
  // Why: a pane waiting for SSH sign-in says so itself; "reconnecting" over it would be false.
  const awaitingSignInHere = managedPanes.some(
    (pane) => ptyRecoveryStatesByPaneId[pane.id]?.reason === 'ssh-sign-in'
  )
  // Why not isolated panes: an Activity thread shows one pane away from this tab's surface.
  const canSpeak =
    controller.isVisible &&
    !isolated &&
    !showSshReconnectOverlay &&
    !awaitingSignInHere &&
    pairingRefusedEnvironmentId === null
  const serverDown = retryingOutageEnvironmentId !== null
  const notice = useRemoteServerNoticeClaim(ownerEnvironmentId, serverDown, canSpeak)
  const [noticeEnvironmentId, setNoticeEnvironmentId] = useState<string | null>(null)
  if (notice.speaks && ownerEnvironmentId !== noticeEnvironmentId) {
    setNoticeEnvironmentId(ownerEnvironmentId)
  }
  const revealed = useCalmStatusReveal(notice.speaks, false, notice.since)
  // Hold only on the eligible outage leader; hidden/sign-in surfaces and handoffs must not overlap another notice.
  const [handedOff, setHandedOff] = useState(false)
  if (notice.speaks && handedOff) {
    setHandedOff(false)
  } else if (!notice.speaks && serverDown && revealed.visible && !handedOff) {
    setHandedOff(true)
  }
  const noticeReveal =
    canSpeak && !handedOff && (notice.speaks || !serverDown)
      ? revealed
      : { visible: false, downSince: null }
  usePublishRemoteServerNoticeShowing(noticeEnvironmentId, noticeReveal.visible)
  if (showSshReconnectOverlay) {
    return null
  }
  return (
    <>
      {noticeEnvironmentId ? (
        <Suspense fallback={null}>
          <RemoteServerOutageNotice
            key={noticeEnvironmentId}
            environmentId={noticeEnvironmentId}
            reveal={noticeReveal}
          />
        </Suspense>
      ) : null}
      {managedPanes.map((pane) => {
        const recoveryState = ptyRecoveryStatesByPaneId[pane.id]
        const awaitingSignIn = recoveryState?.reason === 'ssh-sign-in'
        const transport = paneTransportsRef.current.get(pane.id)
        // Why only when unknown: a bridged pane reports null on purpose and must not borrow the owner's server.
        const paneEnvironmentId = transport?.getRuntimeEnvironmentId
          ? transport.getRuntimeEnvironmentId()
          : ownerEnvironmentId
        const onReconnect = createPaneRecoveryReconnect(
          () => paneTransportsRef.current.get(pane.id),
          pairingRefusedEnvironmentId,
          awaitingSignIn
        )
        // Why mounted with no recovery: the banner's minimum time and hold outlive the recovery itself.
        return createPortal(
          <CalmRemoteRuntimeReconnectBanner
            // Why per pane, not per epoch: a Reconnect click opens a new epoch and must not hide the banner again.
            key={`remote-runtime-reconnect-${pane.id}`}
            recovery={recoveryState && recoveryState.reason !== 'ownership' ? recoveryState : null}
            environmentId={paneEnvironmentId}
            // Why stopped panes too: a card flashing over the notice's hold is the overlap this avoids.
            heldByServer={
              !isolated &&
              !awaitingSignIn &&
              pairingRefusedEnvironmentId === null &&
              notice.quiet &&
              paneEnvironmentId === ownerEnvironmentId
            }
            onReconnect={onReconnect}
            pairingRefused={pairingRefusedEnvironmentId !== null}
            onOpenReplacedServerSettings={serverReplaced ? openReplacedServerSettings : null}
            awaitingSignIn={awaitingSignIn}
          />,
          pane.container,
          `remote-runtime-reconnect-${pane.id}`
        )
      })}
    </>
  )
}
