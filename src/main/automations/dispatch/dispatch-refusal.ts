// Skip coalescing requires a fixed, byte-identical sentence for each refusal reason.
import type { Store } from '../../persistence/loading-store/store'
import type { Automation } from '../../../shared/automations/automation-definition'
import type { AutomationRun } from '../../../shared/automations/history/automation-run'
import {
  resolveAutomationRunTarget,
  type AutomationRunTargetResult
} from '../ownership/run-target-resolution'
import type { AutomationRunWriter } from '../run-history/run-writer'
import type { AutomationRunEvent } from '../../../shared/automation-event-triggers'
import {
  AUTOMATION_RUN_FAILURE_COPY,
  automationRunFailure,
  type AutomationRunFailure
} from '../../../shared/automations/history/automation-run-failure-copy'

export const NO_DISPATCH_HOST = AUTOMATION_RUN_FAILURE_COPY.noDispatchHost
export const MISSED_RUN = AUTOMATION_RUN_FAILURE_COPY.missedGraceWindow

function targetFailure({
  ok: _ok,
  ...failure
}: Extract<AutomationRunTargetResult, { ok: false }>): AutomationRunFailure {
  return failure
}

/** Bot runs launch in main; other runs need a window or the headless dispatcher. */
export function canDispatchTo(
  launchers: { repo: boolean; bot: boolean },
  target: AutomationRunTargetResult
): boolean {
  return target.ok && 'bot' in target ? launchers.bot : launchers.repo
}

/** Decide refusals before creating rows so repeated skips can coalesce. */
export function describeScheduledRefusal(input: {
  target: AutomationRunTargetResult
  canDispatch: boolean
}): AutomationRunFailure | null {
  if (!input.target.ok) {
    return targetFailure(input.target)
  }
  return input.canDispatch ? null : automationRunFailure('noDispatchHost')
}

/** Record refused manual attempts so run history agrees with the caller’s typed conflict. */
export async function recordRefusedAutomationRun(input: {
  store: Store
  runs: AutomationRunWriter
  automation: Automation
  allowRemoteHostScheduling: boolean
}): Promise<void> {
  const target = resolveAutomationRunTarget(input.store, input.automation, {
    allowRemoteHostScheduling: input.allowRemoteHostScheduling
  })
  const run = await input.runs.createRun(input.automation, Date.now(), 'manual')
  const failure = target.ok ? automationRunFailure('noRunnableHost') : targetFailure(target)
  await input.runs.updateRun({
    runId: run.id,
    status: 'skipped_unavailable',
    workspaceId: input.automation.workspaceId,
    ...failure
  })
}

/** Fold broken schedules into one retained skip without interrupting the scheduler tick. */
export async function recordUnevaluableAutomation(input: {
  runs: AutomationRunWriter
  automation: Automation
  error: unknown
}): Promise<void> {
  const { automation } = input
  const failure = automationRunFailure('unevaluableSchedule')
  try {
    // Keep nextRunAt for automatic retry after repair; fold repeated failures to avoid row churn.
    if (await input.runs.repeatSkip(automation.id, failure.error, automation.nextRunAt)) {
      return
    }
    console.error('[automations] failed to evaluate automation:', automation.id, input.error)
    const run = await input.runs.createRun(automation, automation.nextRunAt)
    if (run.status !== 'pending') {
      return
    }
    await input.runs.updateRun({
      runId: run.id,
      status: 'skipped_unavailable',
      workspaceId: automation.workspaceId,
      ...failure
    })
  } catch (writeError) {
    console.error(
      '[automations] failed to record unevaluable automation:',
      automation.id,
      input.error,
      writeError
    )
  }
}

/** How late past grace a run may start: one 60 s tick to reach it and one for jitter. */
const LATE_START_TOLERANCE_MS = 2 * 60 * 1000

/** Whether a run starting now is past grace plus tolerance; the wake gate's own wait never counts. */
export function missedBeyondGrace(input: {
  automation: Automation
  scheduledFor: number
  now: number
  wakeGateDelayMs: number
  /** A scheduled run's spread after its occurrence, which is not lateness. */
  spreadMs?: number
}): boolean {
  const graceMs = input.automation.missedRunGraceMinutes * 60 * 1000
  const lateMs = input.now - input.wakeGateDelayMs - input.scheduledFor - (input.spreadMs ?? 0)
  return lateMs > graceMs + LATE_START_TOLERANCE_MS
}

/** A missed event folds into the previous missed row, so events missed while OneTox was off read as one. */
export async function recordMissedRun(input: {
  runs: AutomationRunWriter
  automation: Automation
  scheduledFor: number
  event?: AutomationRunEvent
}): Promise<AutomationRun> {
  const { runs, automation, scheduledFor, event } = input
  const repeated = event
    ? await runs.repeatSkip(automation.id, MISSED_RUN, scheduledFor, event)
    : null
  if (repeated) {
    return repeated
  }
  const missed = await runs.createRun(
    automation,
    scheduledFor,
    event ? 'event' : 'scheduled',
    event
  )
  if (missed.status !== 'pending') {
    return missed
  }
  return runs.updateRun({
    runId: missed.id,
    status: 'skipped_missed',
    workspaceId: automation.workspaceId,
    ...automationRunFailure('missedGraceWindow')
  })
}
