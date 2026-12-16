// Which event sources reach a bot: each one's events arrive through OneTox Cloud, set up for that bot.
import {
  AUTOMATION_EVENT_KINDS,
  type AutomationEventSource,
  type AutomationEventTrigger
} from './automation-event-triggers'
import type { Bot } from './bot-types'
import { CONNECTOR_SOURCE_NAMES } from './connectors/external-conversation-link'
import {
  hostNotSignedIn,
  unknownHostSignInHint,
  withServerSignInSteps
} from './bots/host-orca-sign-in'

// cloudSignedOut: the bot's host isn't signed in to OneTox Cloud (orcaCloudNeedsSignIn), so nothing
// reaches it through OneTox Cloud. The host's bot record no longer carries per-connector state (the
// enterprise trim removed those fields), so which connectors a bot has isn't known here.
export type BotConnectors = Pick<Bot, 'name'> & {
  cloudSignedOut?: boolean
  /** Its host is a headless OneTox server by this name, whose signed-out copy names it; null on a
   *  computer with OneTox's window; absent from an older host, which didn't say. */
  signInServer?: string | null
  /** Its host's OneTox Cloud sends GitHub's newer events and label= (`triggers.github2`). */
  githubEvents2?: boolean
  /** Its host's OneTox Cloud sends github.workflow_finished (`triggers.workflows`). */
  githubWorkflows?: boolean
  /** Its host's OneTox Cloud sends github.ci_finished (`triggers.ci_finished`). */
  githubCiFinished?: boolean
}

type EventRule = Pick<AutomationEventTrigger, 'source' | 'event'>

/** The sources whose events can start this bot's automations: every source. Which connectors the
 *  bot has lives in OneTox Cloud, not in the host's bot record, so a rule the cloud can't deliver
 *  just never fires rather than being refused at save time. */
export function botEventSources(_bot?: BotConnectors): AutomationEventSource[] {
  return Object.keys(AUTOMATION_EVENT_KINDS).filter((source): source is AutomationEventSource =>
    Object.hasOwn(AUTOMATION_EVENT_KINDS, source)
  )
}

// "Slack events": what a sign-in card is for.
function cloudEventNames(rules: readonly EventRule[]): string {
  const names = rules.map(({ source }) => CONNECTOR_SOURCE_NAMES[source])
  return `${[...new Set(names)].join(' and ')} events`
}

function signedOutRefusal(bot: BotConnectors, rules: readonly EventRule[]): string {
  return withServerSignInSteps(
    [
      `${hostNotSignedIn(bot.signInServer)}, and ${cloudEventNames(rules)} reach ${bot.name} through OneTox Cloud, so nothing was saved.`,
      `Run \`orca bot connectors --offer ${rules[0].source}\` to show your owner a Sign in line in this chat, then save it again once they say they're signed in.`,
      unknownHostSignInHint(bot.signInServer)
    ]
      .filter(Boolean)
      .join(' '),
    bot.signInServer,
    bot.name,
    'bot'
  )
}

/** `trigger-options`' line for a bot whose host isn't signed in to OneTox Cloud. */
export function signedOutTriggerOptionsNote(bot: BotConnectors): string {
  return withServerSignInSteps(
    [
      `${hostNotSignedIn(bot.signInServer)}, and Slack, GitHub and Linear events reach ${bot.name} through OneTox Cloud: before saving one, run \`orca bot connectors --offer <source>\` so your owner sees a Sign in line in this chat, and save it once they say they're signed in.`,
      // An older host doesn't say whether it is a headless server: keep its terminal sign-in in view.
      unknownHostSignInHint(bot.signInServer)
    ]
      .filter(Boolean)
      .join(' '),
    bot.signInServer,
    bot.name,
    'bot'
  )
}

/** Why these rules can't start this bot and what can instead; null when every rule can. */
export function botEventTriggerRefusal(
  bot: BotConnectors,
  triggers: readonly EventRule[]
): string | null {
  // Asked before anything else: signed in, the rest may be fine, and the owner signs in from the chat.
  if (bot.cloudSignedOut && triggers.length > 0) {
    return signedOutRefusal(bot, triggers)
  }
  return null
}

/** Why a saved rule never fires, for a listing; null when it can. */
export function wontFireNote(bot: BotConnectors, triggers: readonly EventRule[]): string | null {
  if (bot.cloudSignedOut && triggers.length > 0) {
    return `won't fire until ${bot.signInServer ?? 'this computer'} signs in to OneTox Cloud (${triggers.map(({ source, event }) => `${source}.${event}`).join(', ')})`
  }
  return null
}
