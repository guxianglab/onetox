// `--on "<source>.<event> in=... contains=... subject=..."`: one event trigger, written by a bot or a person.
import { createHash } from 'node:crypto'
import type {
  AutomationConnectorEventTrigger,
  AutomationEventTrigger
} from '../../shared/automation-event-triggers'
import { legacyPlaceOf, legacySubjectOf } from '../../shared/connector-place-names'
import { RuntimeClientError } from '../runtime/connection/types'
import * as own from './automation-own-trigger-spec'
import { offeredEvents } from './automation-offered-events'

export { offeredEvents }
import { parseRunFilter } from './automation-workflow-run-spec'
import { EVENT_WORDS } from './automation-event-words'

const FILTER_KEYS = ['in', 'contains', 'subject', 'from', 'except', 'label', 'run'] as const
type FilterKey = (typeof FILTER_KEYS)[number]

// A word, or key="quoted value" where \" and \\ stand for themselves.
const TOKEN = /([a-z-]+)="((?:[^"\\]|\\.)*)"|(\S+)/g

function invalid(message: string): RuntimeClientError {
  return new RuntimeClientError('invalid_argument', message)
}

// No event sources survive the enterprise trim: the connector relays (Slack, GitHub, Linear) and
// their event delivery are gone, and no local producer makes automation events. The table stays
// for the parser's shape; every --on event spec is refused until a real source returns.
const EVENTS: Pick<AutomationConnectorEventTrigger, 'source' | 'event'>[] = []

function eventOf(head: string): Pick<AutomationConnectorEventTrigger, 'source' | 'event'> {
  const known = EVENTS.find(({ source, event }) => `${source}.${event}` === head)
  if (!known) {
    throw invalid(
      `Unknown event "${head}". Run \`orca automations trigger-options\` for the events each source has.`
    )
  }
  return known
}

/** Each `key=value` after the event, in order, with how it was written. */
function entriesOf(
  spec: string,
  tokens: RegExpMatchArray[]
): [key: string, value: string, written: string][] {
  return tokens.map(([, quotedKey, quoted, word]) => {
    if (quotedKey !== undefined) {
      return [quotedKey, quoted.replace(/\\(.)/g, '$1'), quotedKey]
    }
    if (!word.includes('=')) {
      throw invalid(`Unknown filter "${word}" in --on "${spec}". Filters are written key=value.`)
    }
    return [word.slice(0, word.indexOf('=')), word.slice(word.indexOf('=') + 1), word]
  })
}

function filtersOf(spec: string, tokens: RegExpMatchArray[]): Map<FilterKey, string> {
  const filters = new Map<FilterKey, string>()
  for (const [key, value, written] of entriesOf(spec, tokens)) {
    const known = FILTER_KEYS.find((entry) => entry === key)
    if (!known) {
      throw invalid(
        `Unknown filter "${written}" in --on "${spec}". Use in=, contains=, subject=, from=, except=, label= or run=.`
      )
    }
    if (filters.has(known) || !value) {
      throw invalid(`--on "${spec}" needs one value for ${known}=.`)
    }
    filters.set(known, value)
  }
  return filters
}

function quoteValue(value: string): string {
  return /[\s"\\]/.test(value) ? `"${value.replace(/["\\]/g, '\\$&')}"` : value
}

/** The trigger as an --on value; parsing it gives the same trigger back. */
export function formatAutomationEventTrigger(trigger: AutomationEventTrigger): string {
  return [
    `${trigger.source}.${trigger.event}`,
    ...(trigger.in?.length ? [`in=${quoteValue(trigger.in.join(','))}`] : []),
    ...(trigger.project?.length ? [`project=${quoteValue(trigger.project.join(','))}`] : []),
    ...(trigger.textContains ? [`contains=${quoteValue(trigger.textContains)}`] : []),
    ...(trigger.label ? [`label=${quoteValue(trigger.label)}`] : []),
    ...(trigger.run ? [`run=${trigger.run}`] : []),
    ...(trigger.subject ? [`subject=${quoteValue(trigger.subject)}`] : []),
    ...own.peopleFilters(trigger, quoteValue),
    ...(trigger.onOwnerMessage ? ['on=mine'] : [])
  ].join(' ')
}

export function parseAutomationEventTrigger(spec: string): AutomationEventTrigger {
  const [head, ...rest] = [...spec.matchAll(TOKEN)]
  if (!head || head[3] === undefined) {
    throw invalid(`--on needs an event as "<source>.<event>", not "${spec}".`)
  }
  const filters = filtersOf(spec, rest)
  const sourceEvent = eventOf(head[3])
  const onSubject = filters.get('subject')?.trim()
  // A blank subject would silently widen the rule to every thread, issue or pull request.
  if (onSubject === '') {
    throw invalid(`--on "${spec}" needs one value for subject=.`)
  }
  // An id or key in its one spelling, so one rule has one id; the host looks the rest up as refs.
  const ids = filters
    .get('in')
    ?.split(',')
    .map((place) => legacyPlaceOf(sourceEvent.source, place) ?? place.trim())
  // A blank place would silently widen the rule to everywhere.
  if (ids?.some((place) => !place)) {
    throw invalid(`--on "${spec}" needs in= to list places, separated by commas.`)
  }
  const { others, fromOwner } = own.parseFromPeople(spec, sourceEvent, filters.get('from'))
  const except = own.parseExceptPeople(spec, filters.get('except'))
  const label = filters.get('label')?.trim()
  if (label !== undefined && head[3] !== 'github.labeled') {
    throw invalid(`--on "${spec}": label= is for github.labeled only.`)
  }
  // A blank label would silently widen the rule to every label.
  if (label === '') {
    throw invalid(`--on "${spec}" needs label= to name a label.`)
  }
  const waited = parseRunFilter(spec, head[3], filters.get('run'), ids)
  // Assigned onto the event, so the trigger stays one source's shape.
  const trigger: AutomationConnectorEventTrigger = Object.assign(
    { id: '' },
    sourceEvent,
    (waited.in ?? ids)?.length ? { in: [...new Set(waited.in ?? ids)].sort() } : {},
    filters.has('contains') ? { textContains: filters.get('contains') } : {},
    label ? { label } : {},
    waited.run ? { run: waited.run } : {},
    onSubject ? { subject: legacySubjectOf(sourceEvent.source, onSubject) ?? onSubject } : {},
    others?.length ? { from: [...new Set(others)].sort() } : {},
    except ? { exceptFrom: except } : {},
    fromOwner ? { fromOwner: true as const } : {}
  )
  // The same rule keeps its id, so run history and the cloud's copy still name it after an edit; the
  // later filters join it only when set, so rules without them keep theirs.
  const {
    source,
    event,
    in: where,
    textContains,
    subject,
    from,
    onOwnerMessage,
    label: named,
    run,
    project
  } = trigger
  const digest = createHash('sha256')
    .update(
      JSON.stringify([
        source,
        event,
        where ?? [],
        textContains ?? '',
        subject ?? '',
        ...(from || onOwnerMessage ? [from ?? [], onOwnerMessage === true] : []),
        ...own.ownIdParts(trigger),
        ...(named ? [`label:${named.toLowerCase()}`] : []),
        ...(run ? [`run:${run}`] : []),
        ...(project ? [`project:${project.join(',')}`] : [])
      ])
    )
    .digest('hex')
  trigger.id = `on-${digest.slice(0, 16)}`
  return trigger
}

/** What starts it, in words: "your owner is mentioned in a channel the bot is in, in C0123, containing "deploy"". */
export function describeAutomationEventTrigger(trigger: AutomationEventTrigger): string {
  const words: Record<string, string> = EVENT_WORDS[trigger.source]
  return [
    words[trigger.event] ?? `${trigger.source}.${trigger.event}`,
    ...(trigger.in?.length ? [`in ${trigger.in.join(', ')}`] : []),
    ...(trigger.project?.length ? [`in ${trigger.project.join(', ')}`] : []),
    ...(trigger.subject ? [`on ${trigger.subject}`] : []),
    ...(trigger.textContains ? [`containing "${trigger.textContains}"`] : []),
    ...(trigger.label ? [`labeled "${trigger.label}"`] : []),
    ...(trigger.run ? [`run ${trigger.run}`] : []),
    ...(own.peopleOf(trigger).length ? [`from ${own.peopleOf(trigger, 'you').join(', ')}`] : []),
    ...(trigger.exceptFrom?.length ? [`except from ${trigger.exceptFrom.join(', ')}`] : []),
    ...(trigger.onOwnerMessage ? ['on your own messages'] : [])
  ].join(', ')
}
