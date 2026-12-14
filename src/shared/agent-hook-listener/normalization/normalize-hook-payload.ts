import { readHookAgentProcess } from '../../agent-status/process/agent-process-presence'
import { isInheritedHookStatus } from '../presence/agent-hook-presence-transition'
import { readHookProcessAdmission } from '../presence/agent-hook-owner-presence'
import { normalizeAgentStatusPayload } from '../../agent-status/contracts/agent-status-types'
import type { AgentMainAgentStatus } from '../../agent-status/lifecycle/main-agent-status'
import type { AgentHookSource } from '../transport/agent-hook-relay'
import { isProcessExitSessionEnd, isUserEndedSessionEnd, parseHookEnvelope } from '../hook-envelope'
import { readFirstString } from '../interactive-tool'
import type { AgentHookEventPayload } from '../listener-event'
import type { HookListenerState } from '../listener-state'
import { extractPromptText } from '../prompt-fields'
import { normalizeProviderEvent } from '../provider-dispatch'
import { hasExplicitUserPrompt } from '../provider-event-routing'
import {
  isOpenCodeSharedServerPost,
  resolveOpenCodeSharedServerEnvelope,
  suppressOpenCodeSharedServerPost,
  trackOpenCodePaneLaunchToken
} from '../opencode-session-registry'
import { readString } from '../tool-input-preview'
import { hasSeparateHookSessionAdmission, readPaneSessionContext } from '../pane-provider-session'
import { readTurnlessPost } from './turnless-post-placeholder'
/** Canonical transport-agnostic normalization entry shared by main and relay listeners. */

export function normalizeHookPayload(
  state: HookListenerState,
  source: AgentHookSource,
  body: unknown,
  expectedEnv: string,
  options: {
    /** A restarted relay has no row to restate, but its client may. */
    deferRowRestatementToClient?: boolean
    previousOpenCodeMainAgent?: AgentMainAgentStatus
    bindingStatusByPaneKey?: ReadonlyMap<string, AgentHookEventPayload>
    /** Spool replay restates recorded evidence; it never advances turn identity. */
    isReplay?: boolean
    admitOpenCodeTui?: (
      identity: Pick<
        AgentHookEventPayload,
        'paneKey' | 'launchToken' | 'hookEventName' | 'hasExplicitPrompt'
      >
    ) => boolean | 'preserve-poster'
  } = {}
): AgentHookEventPayload | null {
  const envelope = parseHookEnvelope(state, source, body, expectedEnv, options.isReplay)
  if (!envelope) {
    return null
  }
  const {
    record,
    eventName,
    paneKey: stampedPaneKey,
    hookPayloadRecord,
    tabId: stampedTabId,
    worktreeId: stampedWorktreeId,
    launchToken: stampedLaunchToken
  } = envelope
  const sessions = readPaneSessionContext(state, source, envelope, eventName)
  const { providerSession, statusAdmissionSession } = sessions
  if (source === 'opencode' && record.opencodeTui === 1 && !providerSession) {
    return null
  }
  if (suppressOpenCodeSharedServerPost(state, source, record, providerSession?.id)) {
    return null
  }
  const extractedPrompt = extractPromptText(hookPayloadRecord)
  // A TUI's physical launch must pass the host fence before borrowing its creator's identity.
  const tuiAdmission =
    source === 'opencode' && record.opencodeTui === 1 && isOpenCodeSharedServerPost(source, record)
      ? options.admitOpenCodeTui?.({
          paneKey: stampedPaneKey,
          launchToken: stampedLaunchToken,
          hookEventName: typeof eventName === 'string' ? eventName : undefined,
          hasExplicitPrompt: hasExplicitUserPrompt(
            source,
            eventName,
            extractedPrompt,
            extractedPrompt.text
          )
        })
      : undefined
  if (tuiAdmission === false) {
    return null
  }
  // Rewrite frozen OpenCode1 server stamps before status/routing/fences use the wrong pane (#21359).
  const stamped = {
    paneKey: stampedPaneKey,
    tabId: stampedTabId,
    worktreeId: stampedWorktreeId,
    launchToken: stampedLaunchToken
  }
  const { paneKey, tabId, worktreeId, launchToken } =
    tuiAdmission === 'preserve-poster'
      ? stamped
      : resolveOpenCodeSharedServerEnvelope({
          state,
          source,
          stamped,
          sessionId: providerSession?.id,
          body: record
        })
  // Track only resolved tokens or stale shared-server stamps can poison the live pane cache.
  if (tuiAdmission !== 'preserve-poster') {
    trackOpenCodePaneLaunchToken(state, paneKey, launchToken)
  }
  const previousStatus = state.lastStatusByPaneKey.get(paneKey)
  const agentProcess = readHookAgentProcess(source, record.agentProcess)
  const admissionStatus =
    hasSeparateHookSessionAdmission(source) && options.bindingStatusByPaneKey
      ? options.bindingStatusByPaneKey.get(paneKey)
      : previousStatus
  // A relay's provider view lags its committed rows; process evidence reads the committed one.
  const processAdmission = readHookProcessAdmission(
    state,
    options.bindingStatusByPaneKey ?? state.lastStatusByPaneKey,
    { paneKey, worktreeId, process: agentProcess }
  )
  if (
    processAdmission.refused ||
    isInheritedHookStatus(
      {
        paneKey,
        worktreeId,
        connectionId: null,
        providerSession: providerSession ?? undefined,
        statusAdmissionSession,
        agentPresence: agentProcess ? { agent: source, process: agentProcess } : undefined,
        payload: { agentType: source, state: 'working', prompt: '' }
      },
      admissionStatus,
      processAdmission.verdict
    )
  ) {
    return null
  }

  const agentPresence = agentProcess
    ? { agent: source, process: agentProcess, sessionOwner: true as const }
    : undefined
  if (agentPresence && isProcessExitSessionEnd(eventName, hookPayloadRecord)) {
    const payload =
      previousStatus?.payload ??
      normalizeAgentStatusPayload({ state: 'done', prompt: '', agentType: source })
    if (!payload) {
      return null
    }
    return {
      paneKey,
      source,
      launchToken,
      tabId,
      worktreeId,
      connectionId: null,
      providerSession: providerSession ?? undefined,
      hookEventName: 'SessionEnd',
      agentPresence: { ...agentPresence, ended: true as const },
      endedByUser: isUserEndedSessionEnd(eventName, hookPayloadRecord) || undefined,
      payload
    }
  }

  const dispatched = normalizeProviderEvent({
    state,
    source,
    eventName,
    promptText: extractedPrompt.text,
    paneKey,
    hookPayload: hookPayloadRecord,
    envelope: record,
    extractedPrompt,
    previousOpenCodeMainAgent: options.previousOpenCodeMainAgent
  })
  const turnlessPost = readTurnlessPost(source, eventName, hookPayloadRecord, {
    hasProviderSession: providerSession !== null,
    clientMayHoldRow: options.deferRowRestatementToClient === true && !previousStatus
  })
  const transportPayload = dispatched.payload ?? turnlessPost.placeholder
  if (!transportPayload) {
    return null
  }

  return {
    paneKey,
    source,
    agentPresence,
    launchToken,
    tabId,
    worktreeId,
    // Normalization is transport-agnostic; only ingestRemote knows the mux identity to stamp.
    connectionId: null,
    hasExplicitPrompt: hasExplicitUserPrompt(
      source,
      dispatched.eventName,
      extractedPrompt,
      dispatched.resolvedPromptText,
      dispatched.hasTranscriptPromptEvidence
    ),
    promptInteractionKey: dispatched.promptInteractionKey,
    hookEventName: typeof dispatched.eventName === 'string' ? dispatched.eventName : undefined,
    toolUseId: readFirstString(hookPayloadRecord, ['tool_use_id', 'toolUseId']),
    toolAgentId: readFirstString(hookPayloadRecord, ['agent_id', 'agentId']),
    toolAgentType: readString(hookPayloadRecord, 'agent_type'),
    ...(providerSession ? { providerSession } : {}),
    ...(statusAdmissionSession ? { statusAdmissionSession } : {}),
    ...turnlessPost.markers,
    ...dispatched.hostTurnSignals,
    ...(dispatched.replyCandidate ? { replyCandidate: dispatched.replyCandidate } : {}),
    payload: transportPayload
  }
}
