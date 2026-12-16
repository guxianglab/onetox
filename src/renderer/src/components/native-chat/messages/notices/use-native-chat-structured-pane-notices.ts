import type { AgentSessionAccountKind } from '../../../../../../shared/agent-session/failures/agent-session-availability'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useNativeChatHostSetup } from '../../host-access/native-chat-host-setup'
import { nativeChatSignInAccount } from '../../host-access/native-chat-sign-in-account'
import { useNativeChatAvailabilityNotice } from './use-native-chat-availability-notice'
import { structuredSessionNotices } from './native-chat-structured-session-notices'
import {
  structuredAgentSessionHostPlace,
  useStructuredAgentSessionHostLabel
} from '../../pane/ownership/use-structured-agent-session-host-label'
import type { NativeChatStructuredViewProps } from '../../native-chat-view-types'
import type { useNativeChatProvisionalLaunch } from '../../host-access/use-native-chat-provisional-launch'
import type { useStructuredNativeChatSubmitReveal } from '../../pane/actions/use-structured-native-chat-submit-reveal'
import type { useStructuredAgentSession } from '../../session/structured/use-structured-agent-session'
import type { NativeChatViewState } from '../../session/status/native-chat-view-state'
import type { StructuredAgentSessionReadFailureNotice } from './structured-agent-session-read-failure-notice'
import type { useNativeChatInstallSlot } from '../../host-access/NativeChatInstallSlot'
import type { useNativeChatHostSendGate } from '../../host-access/use-native-chat-host-send-gate'
import type { NativeChatComposerNotice } from '../../composer/controls/native-chat-composer-notice'
import {
  readAgentSessionFailureFact,
  type AgentSessionFailureFact
} from '../../../../../../shared/agent-session/failures/agent-session-failure'
import { useTranslate } from '../../../../i18n/use-translate'
import { rowsBesideStreamedText } from '../../../../../../shared/agent-session/view/structured-agent-session-streamed-text-rows'

export function useNativeChatStructuredPaneNotices({
  props,
  ownerWorktreeId,
  provisionalLaunch,
  submits,
  startFailures,
  controller,
  deliveryNotices,
  agentLabel,
  viewState,
  readFailure,
  composerError,
  install,
  hostSendGate,
  hostNotice,
  kickoffSignIn
}: {
  props: Omit<NativeChatStructuredViewProps, 'mode'>
  ownerWorktreeId: string | null
  provisionalLaunch: ReturnType<typeof useNativeChatProvisionalLaunch>
  submits: ReturnType<typeof useStructuredNativeChatSubmitReveal>
  startFailures: readonly AgentSessionFailureFact[]
  controller: ReturnType<typeof useStructuredAgentSession>
  deliveryNotices: Parameters<typeof useNativeChatAvailabilityNotice>[0]['deliveryNotices']
  agentLabel: string
  viewState: NativeChatViewState
  readFailure: StructuredAgentSessionReadFailureNotice | null
  composerError: Parameters<typeof structuredSessionNotices>[0]['composerError']
  install: ReturnType<typeof useNativeChatInstallSlot>
  hostSendGate: ReturnType<typeof useNativeChatHostSendGate>
  /** The account a new bot's refused kickoff needs signed in, which its setup card offers. */
  kickoffSignIn?: { account?: AgentSessionAccountKind } | null
  hostNotice: NativeChatComposerNotice | null
}) {
  const t = useTranslate()
  // Where the chat runs, so failure sentences name the machine; only this computer's and runtime
  // environments' hosts remain.
  const hostLabel = useStructuredAgentSessionHostLabel(props.target)
  const remoteHost = props.target.kind === 'environment'
  const launch = { ...provisionalLaunch, retry: submits.retryLaunch }
  const kickoffOwed = kickoffSignIn != null
  const details = provisionalLaunch.failure?.details
  const { demandModelCatalog } = controller.optionSurface
  const installing = install.slot.kind === 'install'
  // A listing read before OneTox installed the agent said it was missing; read again once installed.
  const wasInstalling = useRef(installing)
  useEffect(() => {
    if (wasInstalling.current && !installing) {
      demandModelCatalog?.()
    }
    wasInstalling.current = installing
  }, [installing, demandModelCatalog])
  const launchFailed = provisionalLaunch.lifecycle === 'failed'
  const { retryLaunch } = submits
  // Stable so the setup context only changes with its own state, not every streamed token.
  const onRechecked = useCallback(() => {
    demandModelCatalog?.()
    if (launchFailed) {
      retryLaunch()
    }
  }, [demandModelCatalog, launchFailed, retryLaunch])
  const unavailable = controller.unavailable
  // The host names which account is signed out; a managed-account sign-in can't fix the system one.
  // Failures are status and turn rows, so a streamed reply's text revision keeps the last walk.
  const structureRows = rowsBesideStreamedText(controller.journalItems)
  const account = useMemo(
    () =>
      nativeChatSignInAccount({
        unavailable,
        launchDetails: details,
        items: structureRows,
        submissions: controller.submissions,
        kickoff: kickoffSignIn
      }),
    [unavailable, details, structureRows, controller.submissions, kickoffSignIn]
  )
  const latestSubmission = controller.submissions.at(-1)
  const hasSignInNotice =
    account !== undefined ||
    unavailable?.reason === 'notSignedIn' ||
    details?.reason === 'notSignedIn' ||
    startFailures.some((fact) => fact.kind === 'notSignedIn') ||
    (latestSubmission?.dispatchState === 'rejected' &&
      readAgentSessionFailureFact(latestSubmission.rejection)?.kind === 'notSignedIn')
  const setup = useNativeChatHostSetup({
    ...props,
    worktreeId: ownerWorktreeId,
    account,
    hasSignInNotice,
    failure: provisionalLaunch.failure,
    startFailures,
    journalItems: controller.journalItems,
    onRechecked
  })
  const availability = useNativeChatAvailabilityNotice({
    // While Install shows, it already says what is missing and offers the fix.
    unavailable: installing ? null : unavailable,
    setup,
    agent: props.agent,
    launchFailure: provisionalLaunch.lifecycle === 'failed' ? provisionalLaunch.failure : null,
    journalItems: controller.journalItems,
    submissions: controller.submissions,
    deliveryNotices
  })
  // While Install shows, it says what to do; a start failure's "send again" or Retry can't help.
  const notices = structuredSessionNotices(
    {
      launch: installing ? { ...launch, lifecycle: null } : launch,
      agentLabel,
      hostName: structuredAgentSessionHostPlace(remoteHost, hostLabel, t),
      // Said once: on the pane when the failure took it, else in the composer's notices.
      sessionError:
        viewState.kind === 'error' || !readFailure ? controller.error : readFailure.text,
      readRefusal: viewState.kind !== 'error' && readFailure ? controller.readRefusal : undefined,
      composerError,
      setup,
      availability,
      hostPermission: hostSendGate.notice
    },
    t
  )
  if (hostNotice) {
    notices.push(hostNotice)
  }
  // One Sign in on screen: while the composer's notice has it, transcript rows only say what wasn't sent.
  const signInInComposer = notices.some((notice) => notice.signIn !== undefined)
  // A new bot's setup card offers the kickoff's sign-in, so the composer doesn't repeat it.
  const shown = kickoffOwed ? notices.filter((notice) => notice.signIn === undefined) : notices
  const rowSetup = useMemo(() => ({ ...setup, signInInComposer }), [setup, signInInComposer])
  return { setup: rowSetup, notices: shown }
}
