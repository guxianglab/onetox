import { describe, expect, it } from 'vitest'
import { parseAutomationEventTrigger } from './automation-event-trigger-spec'

describe('--on trigger specs', () => {
  // The enterprise trim retired every connector relay (Slack, GitHub, Linear), so no event source
  // survives: each --on spec with an event refuses, and the shared parse stages still check in order.
  it.each([
    ['', '--on needs an event'],
    ['slack', 'Unknown event "slack"'],
    ['slack.mentioned', 'Unknown event "slack.mentioned"'],
    ['github.labeled', 'Unknown event "github.labeled"'],
    ['linear.assigned', 'Unknown event "linear.assigned"'],
    ['slack.mentioned who=me', 'Unknown filter "who=me"'],
    ['slack.mentioned contains=', 'needs one value for contains='],
    ['slack.message in=C1,', 'Unknown event "slack.message"'],
    ['slack.message subject="   "', 'Unknown event "slack.message"']
  ])('refuses %j', (spec, message) => {
    expect(() => parseAutomationEventTrigger(spec)).toThrow(message)
  })
})
