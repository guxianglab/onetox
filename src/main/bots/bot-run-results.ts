// A bot automation run's result: when its turn ends, its last message goes to the bot's Chat, a note, or nowhere.
import type { AgentMessageSource } from '../../shared/agent-session/journal/agent-session-message-source'
import type {
  Automation,
  AutomationBotTarget
} from '../../shared/automations/automation-definition'
import type { AutomationRun } from '../../shared/automations/history/automation-run'
import type { Bot } from '../../shared/bot-types'
import type { AutomationLaunch } from '../automations/launch/automation-launch'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import type { BotRunResults } from '../automations/bot-automation-launch'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import {
  alertBotCouldNotStart,
  BOT_COULD_NOT_FINISH_COPY,
  notifyBotCouldNotFinish,
  runtimeBotOwnerNotice,
  type BotOwnerNoticeDeps
} from './bot-could-not-finish'
import { chatThatTookIt } from './bot-automation-sessions'
import { requireStructuredHost, runtimeBotChats } from './bot-chat-session'
import { runtimeBotRunNotStarted, showBotRunNotStarted } from './bot-run-not-started'
import { quietBotResultText } from '../../shared/bot-quiet-result'
import { structuredAgentSessionRefusalLine } from '../../shared/agent-session/requests/structured-agent-session-turn-failure'
import { tuiAgentDisplayName } from '../../shared/agent-launch/catalog/tui-agent-display-names'
import { ANSWERED_TOGETHER_NOTICE } from '../../shared/automations/history/automation-run-answered-together'
import * as resultNote from './bot-run-result-note'
import type { BotHomeOf } from '../../shared/bots/bot-home-of'
import { automationHome } from './bot-conversation-acts-for'
import {
  botTurnStartFailureFlags,
  watchBotTurnEnds,
  type BotRunUnavailable,
  type BotTurnEnd
} from './bot-run-turn-watch'

export type BotRunCompletion = Awaited<NonNullable<AutomationLaunch['completion']>>

export type BotRunDeliveryDependencies = BotOwnerNoticeDeps &
  resultNote.BotRunNoteDependencies & {
    sendToChat(bot: Bot, home: BotHomeOf, text: string, from: AgentMessageSource): Promise<unknown>
  }

export type BotRunResult = {
  automation: Pick<Automation, 'id' | 'name' | 'dtstart' | 'bot'>
  run: Pick<AutomationRun, 'id' | 'trigger'>
  bot: Bot
  target: Pick<AutomationBotTarget, 'runsIn' | 'resultsTo' | 'letBotReact'>
  /** The conversation the run went to. */
  sessionId: string
  ended: BotTurnEnd
}

/** The run's conversation as the Chat shows the sender of its result. */
function runSender(sessionId: string, name: string): AgentMessageSource {
  return {
    kind: 'agent',
    senders: isOrcaSessionId(sessionId)
      ? [
          {
            party: {
              address: formatOrcaSessionAddress(sessionId),
              terminalHandle: null,
              orcaSessionId: sessionId
            },
            name
          }
        ]
      : [],
    orchestration: null
  }
}

const COPY = {
  failed: (outcome: string) => `The bot's turn ended without finishing (${outcome}).`,
  chatResult: (automation: string, message: string) => `Result of "${automation}":\n\n${message}`,
  chatFailed: "The result couldn't be sent to the bot's Chat.",
  backgroundTimedOut:
    'Background work did not finish within 30 minutes, so this run finished with its latest update.',
  unavailable: {
    removed:
      "This run's message was removed from the Chat before it was sent, so no result was sent.",
    edited: "This run's message was edited in the Chat before it was sent, so no result was sent.",
    shared: ANSWERED_TOGETHER_NOTICE,
    unattributed:
      "OneTox couldn't tell which reply in the Chat was this run's, so no result was sent.",
    unread: "OneTox couldn't read how this run's turn ended, so no result was sent."
  } satisfies Record<BotRunUnavailable, string>
}

/** Delivers a finished run's result and says how the run ended. */
export async function deliverBotRunResult(
  deps: BotRunDeliveryDependencies,
  result: BotRunResult
): Promise<BotRunCompletion> {
  const { automation, bot, target, ended } = result
  // result_unavailable: never another turn's answer in its place.
  if ('unavailable' in ended && ended.unavailable === 'shared') {
    // Its prompt was handled in that turn; only its own result post is skipped.
    return { status: 'completed', outputSnapshot: null, error: COPY.unavailable.shared }
  }
  if ('unavailable' in ended) {
    return { status: 'dispatch_failed', error: COPY.unavailable[ended.unavailable] }
  }
  if (ended.outcome !== 'success') {
    notifyBotCouldNotFinish(
      deps,
      bot,
      automation,
      {
        title: BOT_COULD_NOT_FINISH_COPY.title(bot.name),
        body: BOT_COULD_NOT_FINISH_COPY.turnEnded(automation.name),
        phone: false
      },
      result.sessionId
    )
    const error = COPY.failed(ended.outcome)
    await resultNote.leave(deps, result, 'couldNotFinish', ended.message.trim() || error)
    const why =
      ended.error ??
      structuredAgentSessionRefusalLine(ended.refusal, tuiAgentDisplayName(bot.agent) ?? undefined)
    return { status: 'dispatch_failed', error: why ?? error, ...botTurnStartFailureFlags(ended) }
  }
  const message = quietBotResultText(ended.message.trim())
  const completed: BotRunCompletion = {
    status: 'completed',
    outputSnapshot: message
      ? { format: 'plain_text', content: message, capturedAt: Date.now(), truncated: false }
      : null,
    ...(ended.backgroundTimedOut ? { error: COPY.backgroundTimedOut } : {})
  }
  const { resultsTo } = target
  if (
    !message ||
    resultsTo === 'none' ||
    resultsTo === 'thread' ||
    (resultsTo === 'chat' && target.runsIn === 'chat')
  ) {
    return completed
  }
  if (resultNote.takesNote(target)) {
    return { ...completed, ...(await resultNote.leave(deps, result, 'finished', message)) }
  }
  if (resultsTo !== 'chat') {
    // No remaining destination (a stale channel or issue target): history alone records it.
    return completed
  }
  try {
    await deps.sendToChat(
      bot,
      deps.homeOf(bot, automation.bot),
      COPY.chatResult(automation.name, message),
      runSender(result.sessionId, automation.name)
    )
    return completed
  } catch (error) {
    console.warn('[bots] could not send a run result to the Chat', error)
    return { ...completed, error: COPY.chatFailed }
  }
}

export function runtimeBotRunResults(runtime: OrcaRuntimeService): BotRunResults {
  const chats = runtimeBotChats(runtime)
  return {
    watch: async () =>
      watchBotTurnEnds(await requireStructuredHost(runtime), { waitForBackgroundWork: true }),
    couldNotStart: (bot, automation, notStarted) => {
      alertBotCouldNotStart(runtimeBotOwnerNotice(runtime), bot, automation)
      if (notStarted) {
        void showBotRunNotStarted(
          runtimeBotRunNotStarted(runtime, chats),
          bot,
          automationHome(runtime, bot, automation.bot),
          notStarted.destination,
          notStarted.card
        )
      }
    },
    deliver: (result) =>
      deliverBotRunResult(
        {
          sendToChat: async (bot, home, text, from) =>
            chatThatTookIt(await chats.sendToChat(bot.id, home, text, from)),
          noteToChat: resultNote.runtimeNoteToChat(runtime, chats),
          homeOf: (bot, target) => automationHome(runtime, bot, target),
          ...runtimeBotOwnerNotice(runtime)
        },
        result
      )
  }
}
