import type { AgentHookSource } from '../../../shared/agent-hook-listener/transport/agent-hook-relay'
import { pickHostTurnEnd } from '../../../shared/agent-status/contracts/agent-status-types'
import type { EnrichedAgentHookEventPayload } from './server-types'
import { AgentHookServerStatusUpdate } from './server-status-update'

export abstract class AgentHookServerStatusRetries extends AgentHookServerStatusUpdate {
  protected readonly replayTranscriptPolls = new Map<
    string,
    { body: unknown; original: EnrichedAgentHookEventPayload }
  >()

  protected clearAllTranscriptPolls(): void {
    this.replayTranscriptPolls.clear()
  }

  protected clearAssistantMessageRetry(paneKey: string): void {
    clearTimeout(this.assistantMessageRetryTimers.get(paneKey))
    this.assistantMessageRetryTimers.delete(paneKey)
  }

  protected clearTranscriptPoll(_paneKey: string): void {
    // Retained agents' status hooks carry complete state; there are no transcript polls to clear.
  }

  protected replaceTranscriptPollRow(
    previous: EnrichedAgentHookEventPayload,
    next: EnrichedAgentHookEventPayload
  ): void {
    // Identity settlement replaces rows, including replayed ones still waiting for the server to bind.
    const poll = this.replayTranscriptPolls.get(previous.paneKey)
    if (poll?.original === previous && next.paneKey === previous.paneKey) {
      poll.original = next
    }
  }

  protected scheduleTranscriptPoll(
    _source: AgentHookSource,
    _body: unknown,
    _original: EnrichedAgentHookEventPayload,
    _delayMs?: number
  ): void {
    // Retained agents' status hooks carry complete state; nothing polls a transcript for more.
  }

  protected scheduleAssistantMessageRetry(
    _source: AgentHookSource,
    _body: unknown,
    _original: EnrichedAgentHookEventPayload,
    _attempt = 1,
    _discoveryReady = false
  ): void {}

  protected applyAssistantMessageRetry(
    source: AgentHookSource,
    body: unknown,
    original: EnrichedAgentHookEventPayload,
    nextAttempt: number,
    requireExactOriginal: boolean
  ): void {
    const current = this.state.lastStatusByPaneKey.get(original.paneKey) as
      | EnrichedAgentHookEventPayload
      | undefined
    if (
      !current ||
      (requireExactOriginal && current !== original) ||
      current.payload.agentType !== original.payload.agentType ||
      current.payload.prompt !== original.payload.prompt ||
      current.payload.lastAssistantMessage
    ) {
      return
    }
    const normalized = this.normalizeLocalHookPayload(source, body)
    if (!normalized.event?.payload.lastAssistantMessage) {
      this.scheduleAssistantMessageRetry(source, body, original, nextAttempt, requireExactOriginal)
      return
    }
    // Stop can precede transcript flush; retries add text while preserving the same turn end.
    this.applyNormalizedStatus(
      { ...normalized.event, ...pickHostTurnEnd(current) },
      normalized.onAccepted
    )
  }
}
