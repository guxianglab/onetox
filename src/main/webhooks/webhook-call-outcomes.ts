// What a call came to, in the words of its automation's run history; kept on this host alone.
import type { AutomationRun } from '../../shared/automations/history/automation-run'
import type { WebhookCallState } from '../../shared/connector-webhook-contract'

const SETTLED: ReadonlySet<WebhookCallState> = new Set([
  'cancelled',
  'refused',
  'missed',
  'unavailable',
  'completed',
  'failed',
  'unverifiable'
])

export function isSettledWebhookCall(call: { state: WebhookCallState }): boolean {
  return SETTLED.has(call.state)
}

export type WebhookCallOutcome = {
  state: WebhookCallState
  runId?: string
  reason?: string
  retryAt?: number
}

/** A run's final status in the words of its call; null while it runs. */
export function settledRunOutcome(run: AutomationRun): WebhookCallOutcome | null {
  const reason = run.error ?? undefined
  switch (run.status) {
    case 'completed':
      return { state: 'completed', runId: run.id }
    case 'dispatch_failed':
      return { state: 'failed', runId: run.id, reason }
    case 'skipped_missed':
      return { state: 'missed', runId: run.id }
    case 'skipped_unavailable':
    case 'skipped_precheck':
    case 'skipped_needs_interactive_auth':
      return { state: 'unavailable', runId: run.id, reason }
    case 'pending':
    case 'dispatching':
    case 'dispatched':
      return null
  }
}
