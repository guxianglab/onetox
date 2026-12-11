// An item's links joined with live state, read-only: each linked Dispatch by its lineage's newest
// worker with its times and report, and PRs from the workspace's own read.
import {
  EVENT_ONLY_SCHEDULE,
  hasAutomationSchedule,
  type AutomationEventTrigger
} from '../../shared/automation-event-triggers'
import { waitRunsAt } from '../../shared/automation-once'
import type { AutomationLabelTrigger } from '../../shared/automations/automation-wait-label'
import {
  botItemPrRefOfUrl,
  type BotItemLinkView,
  type BotItemPullRequest,
  type BotItemWorkerState
} from '../../shared/bots/bot-items'
import type { Automation } from '../../shared/automations/automation-definition'
import type { BotItemLinkRecord } from './bot-items-schema'
import type { BotWorkWorker } from './bot-work-types'
import { workspaceReader, type BotWorkRuntime } from './bot-work-runtime'
import { LinkedWorkerStates, type LinkedWorkerState } from './bot-items-linked-worker-states'

/** The host's automations, read on use. */
export type BotItemAutomations = () => readonly (Pick<
  Automation,
  'id' | 'name' | 'enabled' | 'on'
> &
  Partial<Pick<Automation, 'once' | 'bot' | 'createdAt' | 'dtstart' | 'nextRunAt'>>)[]

export type WorkerRead = LinkedWorkerState & { pr: BotItemPullRequest | null }

const MAX_STALE_RETRIES = 2

export class BotItemLinkJoin {
  private readonly states: LinkedWorkerStates

  constructor(
    private readonly workRuntime: BotWorkRuntime,
    // The host's GitHub caches went with GitHub; the parameter stays until its callers drop it.
    _githubCache: unknown,
    private readonly automations: BotItemAutomations = () => []
  ) {
    this.states = new LinkedWorkerStates(workRuntime)
  }

  /** Each linked Dispatch's worker in one batch, so a follow-up still shows on the item.
   *  `pullRequests: false` skips the workspace and PR reads, for a caller that only needs states. */
  async readLinkedWorkers(
    refs: readonly string[],
    {
      pullRequests = true,
      openPrOnly = false,
      includeReports = true
    }: { pullRequests?: boolean; openPrOnly?: boolean; includeReports?: boolean } = {},
    attempt = 0
  ): Promise<Map<string, WorkerRead>> {
    const unique = [...new Set(refs)]
    const reads = new Map<string, WorkerRead>()
    if (unique.length === 0) {
      return reads
    }
    let states: Map<string, LinkedWorkerState | null>
    let keep: () => void
    let stale: () => boolean
    try {
      ;({ states, keep, stale } = await this.states.readStates(unique, includeReports))
    } catch (error) {
      // Orchestration unreadable: every link reads `unknown`, never success or failure.
      console.warn('[bots] items: could not read linked workers', error)
      return reads
    }
    // Links to one worker (a Dispatch and its follow-ups) read its workspace once; every workspace here
    // reads its repo's worktrees and checks each path once, not once per worker.
    const readWorkspace = workspaceReader(this.workRuntime, new Map(), new Map())
    const prs = new Map<string, Promise<BotItemPullRequest | null>>()
    await Promise.all(
      unique.map(async (ref) => {
        // Left out: it couldn't be read, so its link reads `unknown`.
        if (!states.has(ref)) {
          return
        }
        const state = states.get(ref) ?? null
        if (!state?.worker) {
          reads.set(ref, { worker: null, pr: null, report: null })
          return
        }
        const { worker } = state
        let pr = prs.get(worker.dispatchId)
        if (!pr) {
          pr = pullRequests
            ? this.workerPr(worker, readWorkspace, openPrOnly)
            : Promise.resolve(null)
          prs.set(worker.dispatchId, pr)
        }
        reads.set(ref, { ...state, pr: await pr })
      })
    )
    if (stale() && attempt < MAX_STALE_RETRIES) {
      return this.readLinkedWorkers(refs, { pullRequests, openPrOnly, includeReports }, attempt + 1)
    }
    setImmediate(keep)
    return reads
  }

  /** Lightweight link views for close-guard checks: skips worker report reads and non-open-PR repo scans. */
  async readCloseGuardLinkViews(links: readonly BotItemLinkRecord[]): Promise<BotItemLinkView[]> {
    const refs = links.flatMap((link) => (link.kind === 'dispatch' ? [link.ref] : []))
    const workers = await this.readLinkedWorkers(refs, { openPrOnly: true, includeReports: false })
    const automationsById = links.some((link) => link.kind === 'automation')
      ? new Map(this.automations().map((entry) => [entry.id, entry]))
      : undefined
    return links.map((link) => this.linkView(link, workers.get(link.ref), automationsById))
  }

  /** A write to these Dispatches' rows, or a paired server's verdict on them: their kept reads go (all, on
   *  a deletion), and a read running now keeps nothing it read. */
  workersWritten(dispatchIds: readonly string[] = [], deleted = false): void {
    this.states.noteWrite(dispatchIds, deleted)
  }

  /** Server-hosted work shows no PR state until a remote PR read exists. */
  private async workerPr(
    worker: BotWorkWorker,
    readWorkspace: ReturnType<typeof workspaceReader>,
    openPrOnly = false
  ): Promise<BotItemPullRequest | null> {
    if (worker.host !== 'local') {
      return { shown: false, reason: 'server' }
    }
    const workspace = await readWorkspace(worker, {
      prOnly: true,
      openPrOnly,
      skipGoneCheck: true
    }).catch(() => null)
    const pr = workspace && workspace !== 'gone' ? workspace.pullRequest : null
    if (!pr) {
      return null
    }
    return {
      shown: true,
      ref: botItemPrRefOfUrl(pr.url) ?? pr.url,
      number: pr.number,
      url: pr.url,
      state: pr.state,
      checks: pr.checks,
      review: pr.review,
      title: null,
      checkedAt: null,
      worktreeId: worker.worktreeId
    }
  }

  linkView(
    link: BotItemLinkRecord,
    read: WorkerRead | undefined,
    automationsById?: ReadonlyMap<string, ReturnType<BotItemAutomations>[number]>
  ): BotItemLinkView {
    switch (link.kind) {
      case 'dispatch': {
        const worker = read?.worker ?? null
        return {
          kind: 'dispatch',
          ref: link.ref,
          latest: worker && worker.dispatchId !== link.ref ? worker.dispatchId : null,
          title: worker?.title ?? null,
          state: read ? workerState(worker) : 'unknown',
          ...(worker?.agent ? { agent: worker.agent } : {}),
          // A paired server's released worker also has no handle, though it ran.
          ...(worker?.startFailed && worker.host === 'local'
            ? { neverStarted: true as const }
            : {}),
          host: worker?.hostName ?? (worker && worker.host !== 'local' ? worker.host : null),
          startedAt: worker?.startedAt ?? null,
          settledAt: worker?.settledAt ?? null,
          report: read?.report ?? null,
          reason: read?.reason ?? null,
          pr: read?.pr ?? null
        }
      }
      case 'pr':
        // No host GitHub cache any more, so a `pr:` link with no worker shows as a plain link.
        return { kind: 'pr', ref: link.ref, pr: null }
      case 'url': {
        // A PR URL kept as a plain link is still that PR, with no cached state to show.
        const pr = botItemPrRefOfUrl(link.ref)
        return pr ? { kind: 'pr', ref: pr, pr: null } : { kind: 'url', ref: link.ref }
      }
      case 'file':
        return { kind: link.kind, ref: link.ref }
      case 'automation': {
        // A wait is deleted once it has run, so a gone one wakes nobody.
        const automation = automationsById
          ? automationsById.get(link.ref)
          : this.automations().find((entry) => entry.id === link.ref)
        const wakesAt = automation?.enabled === true ? automationWakesAt(automation) : undefined
        return {
          kind: 'automation',
          ref: link.ref,
          name: automation?.name ?? null,
          active: automation?.enabled === true,
          ...(automation?.on?.length ? { on: automation.on.map(labelTrigger) } : {}),
          ...(wakesAt !== undefined ? { wakesAt } : {})
        }
      }
    }
  }
}

function workerState(worker: BotWorkWorker | null): BotItemWorkerState {
  if (!worker) {
    return 'missing'
  }
  if (worker.startFailed) {
    return 'failed'
  }
  if (worker.stopped) {
    return 'stopped'
  }
  return worker.state === 'unverifiable' ? 'unknown' : worker.state
}

function labelTrigger(trigger: AutomationEventTrigger): AutomationLabelTrigger {
  return {
    source: trigger.source,
    event: trigger.event,
    ...('subject' in trigger && trigger.subject ? { subject: trigger.subject } : {})
  }
}

function automationWakesAt(
  automation: Partial<Pick<Automation, 'once' | 'bot' | 'createdAt' | 'dtstart' | 'nextRunAt'>>
): number | undefined {
  if (automation.once) {
    const due = waitRunsAt(automation)
    return due !== undefined && Number.isFinite(due) && due > 0 ? due : undefined
  }
  if (
    typeof automation.dtstart === 'number' &&
    hasAutomationSchedule({ dtstart: automation.dtstart }) &&
    typeof automation.nextRunAt === 'number' &&
    Number.isFinite(automation.nextRunAt) &&
    automation.nextRunAt > 0 &&
    automation.nextRunAt < EVENT_ONLY_SCHEDULE.dtstart
  ) {
    return automation.nextRunAt
  }
  return undefined
}
