import { describe, expect, it } from 'vitest'
import { offeredEvents, parseAutomationEventTrigger } from './automation-event-trigger-spec'
import { formatAutomationTriggerOptions } from './automation-trigger-options'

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

  it("offers newer GitHub events according to the bot's cloud capabilities", () => {
    const bot = { name: 'Scout', github: {} }
    const older = formatAutomationTriggerOptions('github', bot)
    expect(older).not.toContain('github.ci_passed  when')
    expect(older).not.toContain('label=<name>')
    expect(older).toContain('github.ci_failed  when')
    expect(older).toContain("Scout's Orca Cloud doesn't send github.ci_passed")
    expect(offeredEvents('github', bot)).not.toContain('ci_passed')
    expect(offeredEvents('github', bot)).toContain('ci_failed')
    const newer = { ...bot, githubEvents2: true }
    expect(formatAutomationTriggerOptions('github', newer)).toContain('github.ci_passed  when')
    expect(formatAutomationTriggerOptions('github', newer)).toContain('label=<name>')
    expect(formatAutomationTriggerOptions('github', newer)).not.toContain("doesn't send")
    expect(offeredEvents('github', newer)).toContain('security_alert')
    expect(offeredEvents('slack', bot)).toEqual(['mentioned', 'message', 'reaction'])
  })

  it('says which host is not signed in to Orca Cloud, and on a headless server how it signs in', () => {
    const desktop = formatAutomationTriggerOptions(undefined, {
      name: 'Scout',
      cloudSignedOut: true,
      signInServer: null
    })
    expect(desktop).toContain(
      "This computer isn't signed in to Orca Cloud, and Slack, GitHub and Linear events reach Scout through Orca Cloud"
    )
    expect(desktop).not.toContain('orca auth login')
    // An older host doesn't say whether it has a window: its terminal sign-in stays in view.
    const older = formatAutomationTriggerOptions(undefined, { name: 'Scout', cloudSignedOut: true })
    expect(older).toContain(
      "This computer isn't signed in to Orca Cloud, and Slack, GitHub and Linear events reach Scout through Orca Cloud"
    )
    expect(older).toContain('On a server with no Orca window, `orca auth login` on it signs it in.')
    const server = formatAutomationTriggerOptions(undefined, {
      name: 'Scout',
      cloudSignedOut: true,
      signInServer: 'box1'
    })
    expect(server).toContain("This Orca server (box1) isn't signed in to Orca Cloud")
    expect(server).toContain('`orca auth login` in a terminal on box1')
  })
})
