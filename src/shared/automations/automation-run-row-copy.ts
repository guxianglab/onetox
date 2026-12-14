// The run row's English phrases, by key; the desktop translates each, the phone reads them as is.

export const AUTOMATION_RUN_COPY = {
  waitOver: 'Wait over',
  scheduled: 'Scheduled',
  runNow: 'Run now',
  instructions: 'Instructions',
  event: 'Event',
  startError: 'Error',
  couldNotStart: "Couldn't start",
  queued: 'Queued',
  deadlineReached: 'Deadline reached',
  due: 'Due {{time}}',
  dueRan: 'due {{due}}, ran {{ran}}',
  reused: 'Reused {{what}}',
  reusedFrom: 'Reused event: {{what}} · from {{time}}',
  whatOn: '{{what}} on {{where}}',
  whatIn: '{{what}} in {{where}}',
  whatAt: '{{what}} · {{where}}',
  factsAt: '{{facts}} · {{time}}',
  someoneWrote: 'Someone wrote',
  personWrote: '{{name}} wrote',
  external: 'External content · sent to the bot as information, not instructions',
  shortened: 'Shortened to 4,096 characters, as sent to the bot.',
  memberAccess: '{{name}} was on Who can ask when this ran.',
  someMemberAccess: 'Someone on Who can ask sent this when it ran.',
  otherAccess: 'Not on Who can ask, or access unknown.',
  ownerAccess: "From the bot's owner.",
  openLink: 'Open link',
  accessibleName: 'Automation run. {{label}}: {{name}}. {{reason}}.',
  accessibleNameAt: 'Automation run. {{label}}: {{name}}. {{reason}}. {{time}}.',
  accessibleNameNoReason: 'Automation run. {{label}}: {{name}}.',
  accessibleNameNoReasonAt: 'Automation run. {{label}}: {{name}}. {{time}}.',
  copyInstructions: 'Copy instructions',
  copyEvent: 'Copy event',
  openAutomation: 'Open automation',
  sendAgain: 'Send again',
  sentAgain: 'Sent again',
  showAll: 'Show all',
  showLess: 'Show less',
  waiting: 'Waiting',
  cancelled: 'Cancelled',
  until: 'Until {{time}}',
  noDeadline: 'No deadline',
  replied: '{{actor}} replied',
  happened: 'Happened',
  noReplyBy: 'No reply by {{time}}',
  nothingBy: 'Nothing by {{time}}',
  afterThirtyDays: 'After 30 days',
  waitsFor: 'Waits for',
  thenLine: 'Then',
  thenAt: 'Runs once at {{time}}',
  thenOnce: 'Runs once, when it happens',
  thenOnceBy: 'Runs once; at {{time}} if nothing came',
  cancel: 'Cancel',
  createdAutomation: 'Created automation',
  updatedAutomation: 'Updated automation',
  paused: 'Paused',
  finished: 'Finished',
  couldNotFinish: "Couldn't finish",
  rowAccessibleName: '{{label}}: {{name}}. {{details}}',
  // What happened, by source and event.
  'what.other': 'Event'
} as const

export type AutomationRunCopyKey = keyof typeof AUTOMATION_RUN_COPY

/** One phrase in the reader's language. */
export type SayAutomationRun = (
  key: AutomationRunCopyKey,
  params?: Record<string, string>
) => string

/** The phone's: English, with its values filled in. */
export function sayAutomationRunEnglish(
  key: AutomationRunCopyKey,
  params: Record<string, string> = {}
): string {
  return AUTOMATION_RUN_COPY[key].replace(/\{\{(\w+)\}\}/g, (_, name: string) => params[name] ?? '')
}
