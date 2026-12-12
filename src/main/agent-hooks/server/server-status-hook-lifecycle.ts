import { ClaudeSessionContinuationTracker } from '../../../shared/agent-hook-listener/claude-session-continuation'
import {
  drainAgentHookSpoolAsync,
  type SpoolRecord
} from '../../../shared/agent-hook-listener/transport/agent-hook-spool'
import { hookRootAnswerDeadline } from '../../../shared/agent-hook-listener/presence/hook-root-attempts'
import { AgentHookServerRuntimeEnv } from './server-runtime-env'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AgentHookSource } from '../../../shared/agent-hook-listener/transport/agent-hook-relay'
import type { AgentHookEventPayload } from '../../../shared/agent-hook-listener/listener-event'
import type { EnrichedAgentHookEventPayload } from './server-types'
import { respondAfterAgentToolPluginHooks } from '../tool-events/agent-tool-plugin-hooks'
import { clearAgentToolCallInputs } from '../tool-events/agent-tool-input-cache'
import { ClaudePermissionHookHolds } from './claude-permission-hook-hold'

export abstract class AgentHookServerStatusHookLifecycle extends AgentHookServerRuntimeEnv {
  protected readonly claudeContinuations = new ClaudeSessionContinuationTracker()
  protected readonly claudePermissionHooks = new ClaudePermissionHookHolds()
  private statusHookInitialization: Promise<void> | null = null
  private restoredOwnersChecked: Promise<void> = Promise.resolve()

  protected stopStatusHookLifecycle(): void {
    this.claudeContinuations.requests.clear()
    this.claudePermissionHooks.drain()
    clearAgentToolCallInputs()
  }

  /** Settles once replayed hooks are in and each replayed pane's agent was probed once. */
  whenRestoredOwnersChecked(): Promise<void> {
    return (this.statusHookInitialization ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => this.restoredOwnersChecked)
  }

  /** Answers a hook post: a worker's PermissionRequest waits for its coordinator's or person's answer;
   *  plugins see only calls status accepted, so a fenced or reused pane's old agent is skipped. */
  protected async respondToHook(
    req: IncomingMessage,
    res: ServerResponse,
    source: AgentHookSource,
    body: unknown,
    accepted: AgentHookEventPayload | null
  ): Promise<void> {
    await respondAfterAgentToolPluginHooks(res, source, body, req.headers, accepted)
  }

  /** Whether the pane's agent can take typed input now: its process runs and isn't stopped by job
   *  control (Ctrl-Z, then another program in front). A silent idle mod proves neither. */
  async agentAcceptsInput(paneKey: string): Promise<boolean> {
    if ((await this.checkAgentPresence(paneKey)) === 'exited') {
      return false
    }
    const row = this.state.lastStatusByPaneKey.get(this.resolvePaneKeyAlias(paneKey))
    return row?.agentPresence?.suspended !== true && row?.agentPresence?.ended !== true
  }

  protected override commitStatusRowMutation(
    before: EnrichedAgentHookEventPayload | null | undefined,
    after: EnrichedAgentHookEventPayload | null | undefined,
    emit = true
  ): boolean {
    if (before && before !== after) {
      this.claudeContinuations.requests.cancel(before.paneKey)
    }
    const committed = super.commitStatusRowMutation(before, after, emit)
    if (
      before &&
      (!after || after.agentPresence?.ended || before.payload.agentType !== after.payload.agentType)
    ) {
      clearAgentToolCallInputs(before.paneKey)
    }
    return committed
  }

  setStatusHooksEnabled(enabled: boolean): void {
    if (enabled === this.statusHooksEnabled) {
      return
    }
    this.claudeContinuations.requests.clear()
    this.statusHookGeneration += 1
    if (!enabled) {
      clearAgentToolCallInputs()
      this.flushStatusPersistSync()
      this.stopOpenCodeBinderLoop()
      this.clearAllAssistantMessageRetries()
      this.clearAllTranscriptPolls()
    }
    this.statusHooksEnabled = enabled
    if (enabled && this.server) {
      void this.initializeStatusHookOwner().catch((error: unknown) => {
        console.error('[agent-hooks] status initialization failed', error)
      })
      this.startOpenCodeBinderLoop()
    }
  }

  /** Opens what a `holdIngress` start left closed; set only while it is held. */
  protected heldIngress: (() => Promise<void>) | null = null

  protected initializeStatusHookOwner(): Promise<void> {
    // A held load skips the spool, so it is never shared: the open's own load must be the one that drains it.
    if (this.heldIngress) {
      return this.loadStatusHookOwner()
    }
    this.statusHookInitialization ??= this.loadStatusHookOwner().finally(() => {
      this.statusHookInitialization = null
    })
    return this.statusHookInitialization
  }

  private async loadStatusHookOwner(): Promise<void> {
    const token = this.token
    const statusHookGeneration = this.statusHookGeneration
    if (!this.ownerStateInitialized) {
      // Hydrate before binding so the first live hook sees restored ownership.
      if (this.lastStatusFilePath) {
        this.hydrateLastStatusFromDisk()
      }
      this.captureHydratedAuthorityCommitments()
      // Held, the offline spool stays unread: draining consumes it, and no undo puts it back.
      if (this.heldIngress) {
        return
      }
      // Drain before binding so replay cannot race live hooks.
      if (this.endpointDir) {
        const replayedPaneKeys = new Set<string>()
        // Why: records replay in order, so a per-record allowance would add up across panes.
        const answerBy = hookRootAnswerDeadline()
        await drainAgentHookSpoolAsync({
          endpointDir: this.endpointDir,
          getPersistedLaunchTokenHash: (paneKey) =>
            this.hydratedLaunchTokenHashByPaneKey.get(this.resolvePaneKeyAlias(paneKey)),
          ingest: async (record: SpoolRecord) => {
            if (this.token !== token || this.statusHookGeneration !== statusHookGeneration) {
              throw new Error('Status hook spool replay interrupted')
            }
            await this.ingestSpoolRecord(record, answerBy)
            replayedPaneKeys.add(this.resolvePaneKeyAlias(record.paneKey))
          }
        })
        if (this.token !== token || this.statusHookGeneration !== statusHookGeneration) {
          return
        }
        // Replayed owners may have died while Orca was down; probe each pane once.
        this.restoredOwnersChecked = Promise.allSettled(
          [...replayedPaneKeys].map((paneKey) => this.checkAgentPresence(paneKey))
        ).then(() => undefined)
      }
      this.ownerStateInitialized = true
    }
  }
}
