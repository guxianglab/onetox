import {
  isAgentInterruptInputIntent,
  isNavigationEscapeIntent,
  requiresDoubleEscapeInterrupt,
  shouldIgnoreInterruptIntent,
  type AgentInterruptInferenceRequest
} from '../../../shared/agent-status/lifecycle/agent-interrupt-intent'
import { AGENT_STATUS_STALE_AFTER_MS } from '../../../shared/agent-status/contracts/agent-status-freshness'
import type { AgentType } from '../../../shared/agent-status/contracts/agent-status-types'
import type { AgentQuestionAnsweredInferenceRequest } from '../../../shared/agent-status/lifecycle/agent-question-answered-intent'
import type { EnrichedAgentHookEventPayload } from './server-types'
import { equivalentInterruptAgentType, isValidPaneKey } from './server-status-identity'
import { AgentHookServerRowOwnership } from './server-row-ownership'

export abstract class AgentHookServerStatusInference extends AgentHookServerRowOwnership {
  /** Claude/Codex question inference is gone with the agents; the IPC contract stays and always answers no. */
  inferQuestionAnswered(_request: AgentQuestionAnsweredInferenceRequest): boolean {
    return false
  }

  inferInterrupt(request: AgentInterruptInferenceRequest): boolean {
    return this.applyInterruptInference(request)
  }

  private applyInterruptInference(request: AgentInterruptInferenceRequest): boolean {
    if (!isValidPaneKey(request.paneKey)) {
      return false
    }
    if (!isAgentInterruptInputIntent(request.intent)) {
      return false
    }
    const existing = this.state.lastStatusByPaneKey.get(request.paneKey) as
      | EnrichedAgentHookEventPayload
      | undefined
    if (!existing) {
      return false
    }
    if (existing.providerSessionOnly) {
      return false
    }
    // Restored work needs live confirmation before inference can settle it.
    if (existing.restoredUnconfirmed) {
      return false
    }
    const payload = existing.payload
    const agentType: AgentType | undefined = payload.agentType
    if (shouldIgnoreInterruptIntent(agentType, request.intent)) {
      return false
    }
    // These TUIs use one Escape for navigation; only a double Escape proves cancel intent.
    if (requiresDoubleEscapeInterrupt(agentType, request.intent) && request.inputCount !== 2) {
      return false
    }
    // Match the baseline so delayed inference cannot overwrite a newer hook.
    if (
      payload.state !== 'working' ||
      !equivalentInterruptAgentType(agentType, request.baselineAgentType) ||
      payload.prompt !== request.baselinePrompt ||
      existing.receivedAt !== request.baselineUpdatedAt ||
      existing.stateStartedAt !== request.baselineStateStartedAt ||
      Date.now() - existing.receivedAt > AGENT_STATUS_STALE_AFTER_MS
    ) {
      return false
    }
    // Enforce navigation exclusions here too; direct requests can bypass the renderer.
    if (isNavigationEscapeIntent(agentType, request.intent)) {
      return false
    }
    const childWorkEvidenced =
      payload.subagents?.some((subagent) => subagent.state !== 'idle') === true
    // Ctrl+C at an idle main prompt cannot cancel child work; older peers use the child-evidence guard.
    if (payload.mainAgent ? payload.mainAgent.state !== 'working' : childWorkEvidenced) {
      return false
    }
    const inferred = this.settleTurnWithoutStop(existing, 'cancellation')
    if (!inferred) {
      return false
    }
    console.debug('[agent-hooks] inferred interrupted agent status', {
      paneKey: inferred.paneKey,
      agentType,
      intent: request.intent
    })
    return true
  }

  /** End a working main-agent turn whose Stop hook never comes; cancellation marks an interrupt. */
  private settleTurnWithoutStop(
    existing: EnrichedAgentHookEventPayload,
    outcome?: 'cancellation'
  ): EnrichedAgentHookEventPayload | undefined {
    if (this.terminalPaneLifecycle?.isStopping(existing.paneKey)) {
      return undefined
    }
    const { payload } = existing
    const agentType = payload.agentType
    const state = 'done' as const
    return this.applyRestatedStatus({
      paneKey: existing.paneKey,
      tabId: existing.tabId,
      worktreeId: existing.worktreeId,
      connectionId: existing.connectionId,
      providerSession: existing.providerSession,
      launchToken: existing.launchToken,
      hostTurnRevision: existing.hostTurnRevision,
      source: existing.source,
      payload: {
        state,
        prompt: payload.prompt,
        agentType,
        ...(payload.model ? { model: payload.model } : {}),
        // Older readers use interrupted on done rows; monitoring rows keep cancellation on mainAgent.outcome.
        ...(state === 'done' && outcome ? { interrupted: true } : {}),
        // Idle children remain display state across inferred cancellation.
        ...(payload.subagents ? { subagents: payload.subagents } : {}),
        mainAgent: {
          state: 'done',
          ...(outcome ? { outcome } : {}),
          stateStartedAt: Date.now()
        }
      }
    })
  }
}
