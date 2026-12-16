// Drains filled Feishu/Lark rows from OneTox's shared journal reply outbox with bounded backoff retry.
import type {
  JournalConnectorReplyOutcome,
  JournalConnectorReplyRow
} from '../../shared/agent-session/journal/journal-connector-reply'
import type { JournalSqlConnectorReplies } from '../native-chat/agent-session-journal/connector-replies/journal-sql-connector-replies'
import { deliverLarkAnswer, type LarkDeliveryTarget } from './lark-bridge-delivery'
import { parseLarkConversationExternalId } from './lark-message-text'
import type { LarkRestClient } from './lark-rest-client'
import type { LarkStateStore } from './lark-state-store'

/** The reply journal's reads and writes, as the retained store exposes them. */
type ConnectorReplyJournal = Pick<
  JournalSqlConnectorReplies,
  'read' | 'readOwed' | 'fillOutcomes' | 'sent'
>

// The thread's words for a row with no prose.
const NO_ANSWER = 'I finished without writing a reply. Ask again if you still need one.'
const TOOLS_RAN_NOTE = 'I may have already taken some actions, so check before asking again.'

/** What the thread reads for an outcome with no prose. */
function outcomeSentence(
  outcome: JournalConnectorReplyOutcome,
  hostName: string,
  toolsRan?: boolean
): string {
  switch (outcome) {
    case 'no_answer':
      return toolsRan ? `${NO_ANSWER} ${TOOLS_RAN_NOTE}` : NO_ANSWER
    case 'answered':
    case 'quiet':
      return `Done on ${hostName}, without a written answer.`
    case 'interrupted':
    case 'failed':
      return `The agent on ${hostName} stopped before it answered. Send again to retry.`
    case 'cancelled':
    case 'withdrawn':
    case 'stop_covered':
      return `Stopped on ${hostName}.`
    case 'cleared':
      return 'The chat was cleared in OneTox before this was answered. Ask again.'
    case 'not_found':
      return `OneTox on ${hostName} no longer has this request. Ask again.`
    case 'unattributed':
      return `Done on ${hostName}, answered together with the earlier messages.`
  }
}

const OUTBOX_PAGE_SIZE = 50
const OUTBOX_RETRY_BASE_MS = 1_000
const OUTBOX_RETRY_MAX_MS = 30_000

export const larkReplyAccount = (appId: string): string => `lark:${appId}`

type FilledRow = JournalConnectorReplyRow & { fill: NonNullable<JournalConnectorReplyRow['fill']> }

export type LarkReplyDrainerDeps = {
  stateStore: LarkStateStore
  getClient: (appId: string) => LarkRestClient | null
  listConnectedAppIds: () => string[]
  getBotNameForApp: (appId: string) => string
  replyJournal?: () => ConnectorReplyJournal | null
  replyInThreadDisabled: Set<string>
  recallStatusCard: (client: LarkRestClient, externalId: string) => Promise<void>
  retryBaseMs?: number
}

export class LarkReplyDrainer {
  private readonly deps: LarkReplyDrainerDeps
  private readonly retryBaseMs: number
  private readonly inFlight = new Set<string>()
  private readonly running = new Map<string, Promise<void>>()
  private readonly again = new Set<string>()
  private readonly retryTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly retryAttempts = new Map<string, number>()
  private epoch = 0

  constructor(deps: LarkReplyDrainerDeps) {
    this.deps = deps
    this.retryBaseMs = deps.retryBaseMs ?? OUTBOX_RETRY_BASE_MS
  }

  stop(): void {
    this.epoch += 1
    this.inFlight.clear()
    this.again.clear()
    for (const timer of this.retryTimers.values()) {
      clearTimeout(timer)
    }
    this.retryTimers.clear()
    this.retryAttempts.clear()
  }

  clearApp(appId: string): void {
    this.epoch += 1
    this.again.delete(appId)
    const timer = this.retryTimers.get(appId)
    if (timer) {
      clearTimeout(timer)
      this.retryTimers.delete(appId)
    }
    this.retryAttempts.delete(appId)
  }

  async drain(onlyAppId?: string): Promise<void> {
    const journal = this.deps.replyJournal?.() ?? null
    if (!journal) {
      return
    }
    const appIds = onlyAppId ? [onlyAppId] : this.deps.listConnectedAppIds()
    await Promise.all(appIds.map((appId) => this.drainAppSingleFlight(journal, appId)))
  }

  private drainAppSingleFlight(journal: ConnectorReplyJournal, appId: string): Promise<void> {
    const existing = this.running.get(appId)
    if (existing) {
      this.again.add(appId)
      return existing
    }
    const run = (async () => {
      do {
        this.again.delete(appId)
        await this.drainApp(journal, appId)
      } while (this.again.has(appId))
    })().finally(() => {
      this.running.delete(appId)
    })
    this.running.set(appId, run)
    return run
  }

  private async drainApp(journal: ConnectorReplyJournal, appId: string): Promise<void> {
    const client = this.deps.getClient(appId)
    if (!client) {
      return
    }
    const account = larkReplyAccount(appId)
    const epoch = this.epoch
    let page: JournalConnectorReplyRow[]
    try {
      page = await journal.readOwed(account, null, OUTBOX_PAGE_SIZE)
    } catch (error) {
      console.warn('[lark-bridge] could not read reply outbox', error)
      if (epoch === this.epoch) {
        this.scheduleRetry(appId)
      }
      return
    }
    const groups = new Map<string, FilledRow[]>()
    for (const row of page) {
      if (row.conversation.source !== 'lark' || !row.fill || this.inFlight.has(row.deliveryId)) {
        continue
      }
      const key = `${row.conversation.externalId}\0${row.fill.answerDeliveryId}`
      groups.set(key, [...(groups.get(key) ?? []), { ...row, fill: row.fill }])
    }
    const claimed: { head: FilledRow; ids: string[] }[] = []
    for (const group of groups.values()) {
      const ids = group.map((r) => r.deliveryId)
      ids.forEach((id) => this.inFlight.add(id))
      claimed.push({ head: group[0]!, ids })
    }
    let hadFailure = false
    let sentCount = 0
    for (const { head, ids } of claimed) {
      if (epoch !== this.epoch) {
        ids.forEach((id) => this.inFlight.delete(id))
        continue
      }
      try {
        await this.sendGroup(client, appId, head)
        await journal.sent(ids.map((deliveryId) => ({ account, deliveryId })))
        sentCount += 1
      } catch (error) {
        hadFailure = true
        console.warn('[lark-bridge] reply delivery failed; will retry', { appId, error })
      } finally {
        ids.forEach((id) => this.inFlight.delete(id))
      }
    }
    if (epoch !== this.epoch) {
      return
    }
    if (hadFailure) {
      this.scheduleRetry(appId)
      return
    }
    this.retryAttempts.delete(appId)
    if (page.length >= OUTBOX_PAGE_SIZE && sentCount > 0) {
      this.again.add(appId)
    }
  }

  private async sendGroup(client: LarkRestClient, appId: string, row: FilledRow): Promise<void> {
    const { outcome, prose, answerDeliveryId, tookMs, toolsRan } = row.fill
    const externalId = row.conversation.externalId
    await this.deps.recallStatusCard(client, externalId)
    if (outcome === 'quiet' || outcome === 'unattributed' || outcome === 'stop_covered') {
      return
    }
    const target = this.resolveTarget(appId, externalId)
    if (!target) {
      return
    }
    const markdown =
      outcome === 'answered' && prose ? prose : outcomeSentence(outcome, 'OneTox', toolsRan)
    const footerText =
      outcome === 'answered' && tookMs !== undefined
        ? `${target.botName} · Took ${Math.max(1, Math.round(tookMs / 1_000))}s`
        : target.botName
    await deliverLarkAnswer(client, target, markdown, footerText, {
      replyInThreadDisabled: this.deps.replyInThreadDisabled,
      uuid: answerDeliveryId
    })
  }

  private resolveTarget(appId: string, externalId: string): LarkDeliveryTarget | null {
    const parsed = parseLarkConversationExternalId(externalId)
    if (!parsed || parsed.appId !== appId) {
      return null
    }
    const botName = this.deps.getBotNameForApp(appId)
    const thread = this.deps.stateStore.findThread(appId, { threadId: parsed.containerId })
    return thread
      ? {
          appId,
          botName,
          chatId: thread.chatId,
          replyToMessageId: thread.rootMessageId,
          isGroup: true
        }
      : { appId, botName, chatId: parsed.containerId, isGroup: false }
  }

  private scheduleRetry(appId: string): void {
    if (this.retryTimers.has(appId)) {
      return
    }
    const attempt = this.retryAttempts.get(appId) ?? 0
    this.retryAttempts.set(appId, attempt + 1)
    const delayMs = Math.min(OUTBOX_RETRY_MAX_MS, this.retryBaseMs * 2 ** attempt)
    const timer = setTimeout(() => {
      this.retryTimers.delete(appId)
      void this.drain(appId)
    }, delayMs)
    timer.unref?.()
    this.retryTimers.set(appId, timer)
  }
}
