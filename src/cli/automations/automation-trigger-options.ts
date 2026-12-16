// `orca automations trigger-options`: what can start an automation. The enterprise trim retired
// every connector relay (Slack, GitHub, Linear), so no event source survives: only a schedule and
// a one-time reminder start one, and any --on event spec is refused.
import type { AutomationEventSource } from '../../shared/automation-event-triggers'
import type { BotConnectors } from '../../shared/bot-event-sources'
import { RuntimeClientError } from '../runtime/connection/types'

// Empty until a real event producer returns; no connector relay survives the trim.
const ALL_SOURCES: readonly AutomationEventSource[] = []

function isKnownSource(raw: string): raw is AutomationEventSource {
  return ALL_SOURCES.some((source) => source === raw)
}

export function offeredEventSources(
  only?: AutomationEventSource
): readonly AutomationEventSource[] {
  return only ? ALL_SOURCES.filter((source) => source === only) : ALL_SOURCES
}

/** What can start an automation, for `orca automations trigger-options`: a schedule or a one-time
 *  reminder only, so it says so instead of listing events nothing delivers. */
export function formatAutomationTriggerOptions(
  _only?: AutomationEventSource,
  _bot?: BotConnectors
): string {
  return [
    '"You" below is the bot\'s owner.',
    'No event starts an automation on this build: its connector relays (Slack, GitHub, Linear and webhooks) are retired. Only a time starts one: `--trigger` for a schedule, or `--once --by <ISO time>` alone for a one-time reminder ("in 10 minutes"). Run this again before saying an event can\'t start one: the list grows as connectors and OneTox update.',
    'A run gets your prompt, then what started it. `orca skills get orca-cli --reference automations` has the flags, where a run happens, and where its results go.'
  ].join('\n\n')
}

export function parseAutomationEventSource(
  raw: string | undefined
): AutomationEventSource | undefined {
  if (raw === undefined) {
    return undefined
  }
  if (!isKnownSource(raw)) {
    throw new RuntimeClientError(
      'invalid_argument',
      'This build has no event sources: an automation starts on a schedule (--trigger) or once at a time (--once --by).'
    )
  }
  return raw
}
