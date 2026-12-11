import { ClaudeHelperKillPoller } from '../../../shared/agent-hook-listener/providers/claude/transcripts/claude-helper-kill-poller'
import { retainTmuxHookWriterTopology } from './cli-writer-observation'
import {
  pollCodexTranscriptStatus,
  readCodexTranscriptPoll,
  type CodexTranscriptPollReads
} from '../../../shared/agent-hook-listener/providers/codex/codex-transcript-poll'
import type { AgentHookSource } from '../../../shared/agent-hook-listener/transport/agent-hook-relay'
import { pickHostTurnEnd } from '../../../shared/agent-status/contracts/agent-status-types'
import {
  shouldPollHookTranscript,
  hookTranscriptWatchPath,
  transcriptPollUpdate
} from '../../../shared/agent-hook-listener/transcript-poll-policy'
import { AgentTranscriptPollScheduler } from '../../../shared/agent-hook-listener/transcripts/agent-transcript-poll-scheduler'
import type { EnrichedAgentHookEventPayload, IncomingAgentHookEvent } from './server-types'
import { codexReplayLeftTranscriptWork } from '../../../shared/agent-hook-listener/providers/codex/codex-state'
import { CODEX_SUBAGENT_POLL_MS } from './server-constants'
import { AgentHookServerStatusUpdate } from './server-status-update'

type TranscriptPoll = {
  source: AgentHookSource
  body: unknown
  original: EnrichedAgentHookEventPayload
  delayMs?: number
}

export abstract class AgentHookServerStatusRetries extends AgentHookServerStatusUpdate {
  private observedLocalHook?: { accepted: boolean; receivedAt?: number }
  private readonly claudeHelperKills = new ClaudeHelperKillPoller(this.state, {
    current: (paneKey) => this.state.lastStatusByPaneKey.get(paneKey),
    publish: (event) => {
      this.applyRestatedStatus(event)
    },
    listening: () =>
      this.server?.listening === true && this.statusHooksEnabled && this.ownerStateInitialized
  })

  private readonly transcriptPollScheduler = new AgentTranscriptPollScheduler<TranscriptPoll>(
    CODEX_SUBAGENT_POLL_MS,
    (paneKey, poll) => this.runTranscriptPoll(paneKey, poll)
  )

  protected readonly replayTranscriptPolls = new Map<
    string,
    { body: unknown; original: EnrichedAgentHookEventPayload }
  >()

  protected applyObservedLocalHook(
    incoming: IncomingAgentHookEvent,
    onAccepted?: () => void,
    receivedAt?: number
  ): EnrichedAgentHookEventPayload | undefined {
    const previous = this.observedLocalHook
    const context = { accepted: false, receivedAt }
    this.observedLocalHook =
      incoming.payload.agentType === 'claude' && incoming.connectionId === null
        ? context
        : undefined
    try {
      return this.applyNormalizedStatus(incoming, () => {
        onAccepted?.()
        context.accepted = true
      })
    } finally {
      this.observedLocalHook = previous
    }
  }

  protected override commitStatusRowMutation(
    before: EnrichedAgentHookEventPayload | null | undefined,
    after: EnrichedAgentHookEventPayload | null | undefined,
    emit = true
  ): boolean {
    const hook = this.observedLocalHook
    // Held/restated rows retain their stamp; only a newly admitted typed hook owns observation.
    if (hook?.accepted) {
      hook.accepted = false
      if (after?.observation?.origin === 'hook' && after.observation !== before?.observation) {
        this.claudeHelperKills.schedule(after, hook.receivedAt)
      }
    }
    return super.commitStatusRowMutation(before, after, emit)
  }

  protected activateClaudeHelperObservations(): void {
    this.claudeHelperKills.activate()
  }

  protected clearAllTranscriptPolls(): void {
    this.replayTranscriptPolls.clear()
    this.transcriptPollScheduler.clearAll()
    this.claudeHelperKills.clearAll()
  }

  protected clearAssistantMessageRetry(paneKey: string): void {
    clearTimeout(this.assistantMessageRetryTimers.get(paneKey))
    this.assistantMessageRetryTimers.delete(paneKey)
  }

  protected clearTranscriptPoll(paneKey: string): void {
    this.transcriptPollScheduler.clear(paneKey)
    this.claudeHelperKills.clear(paneKey)
  }

  protected replaceTranscriptPollRow(
    previous: EnrichedAgentHookEventPayload,
    next: EnrichedAgentHookEventPayload
  ): void {
    // Identity settlement replaces rows, including replayed ones still waiting for the server to bind.
    for (const poll of [
      this.transcriptPollScheduler.peek(previous.paneKey),
      this.replayTranscriptPolls.get(previous.paneKey)
    ]) {
      if (poll?.original === previous && next.paneKey === previous.paneKey) {
        poll.original = next
      }
    }
  }

  /** Replay drains before the server binds, and a poll that runs then is dropped, so these wait for it to listen. */
  protected requestReplayTranscriptPoll(
    body: unknown,
    original: EnrichedAgentHookEventPayload
  ): void {
    if (!codexReplayLeftTranscriptWork(this.state, original.paneKey)) {
      return
    }
    if (this.server) {
      this.scheduleTranscriptPoll('codex', body, original)
    } else {
      this.replayTranscriptPolls.set(original.paneKey, { body, original })
    }
  }

  protected scheduleReplayTranscriptPolls(): void {
    for (const { body, original } of this.replayTranscriptPolls.values()) {
      this.scheduleTranscriptPoll('codex', body, original)
    }
    this.replayTranscriptPolls.clear()
  }

  protected scheduleTranscriptPoll(
    source: AgentHookSource,
    body: unknown,
    original: EnrichedAgentHookEventPayload,
    delayMs?: number
  ): void {
    if (source !== 'codex') {
      return
    }
    if (!shouldPollHookTranscript(this.state, source, original)) {
      this.transcriptPollScheduler.clear(original.paneKey)
      return
    }
    this.transcriptPollScheduler.schedule(
      original.paneKey,
      { source, body, original, delayMs },
      hookTranscriptWatchPath(this.state, source, original.paneKey),
      delayMs
    )
  }

  private runTranscriptPoll(paneKey: string, poll: TranscriptPoll): void | Promise<void> {
    if (!this.ownsTranscriptPoll(paneKey, poll)) {
      return
    }
    if (poll.source !== 'codex') {
      return
    }
    // Why: rollout reads stay off the main thread (#43539); the next tick waits for this one.
    return readCodexTranscriptPoll(this.state, paneKey).then((reads) => {
      // A hook that replaced the row mid-read owns the pane's poll now; its reads still apply.
      const current = this.transcriptPollScheduler.peek(paneKey)
      const owner = this.ownsTranscriptPoll(paneKey, poll)
        ? poll
        : current?.source === 'codex' && this.ownsTranscriptPoll(paneKey, current)
          ? current
          : undefined
      try {
        if (owner) {
          this.applyTranscriptPoll(paneKey, owner, reads)
        }
      } finally {
        reads.batch.release()
      }
    })
  }

  // Recheck ownership at callback time; newer events supersede this payload even if children remain.
  private ownsTranscriptPoll(_paneKey: string, { original }: TranscriptPoll): boolean {
    return Boolean(this.server) && this.state.lastStatusByPaneKey.get(original.paneKey) === original
  }

  private applyTranscriptPoll(
    _paneKey: string,
    poll: TranscriptPoll,
    codexReads: CodexTranscriptPollReads
  ): void {
    const { source, body, original } = poll
    const normalized = pollCodexTranscriptStatus(this.state, original, body, this.env, codexReads)
    if (!normalized) {
      return
    }
    // A poll's Stop is read from the hook body too, so a tmux host keeps its shared topology.
    retainTmuxHookWriterTopology(normalized, body)
    const update = transcriptPollUpdate(source, original, normalized)
    const next = update ? this.applyNormalizedStatus(update) : original
    if (next) {
      this.scheduleTranscriptPoll(source, body, next)
    }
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
