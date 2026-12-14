// What each source's events and filters are, in words, for trigger-options and a rule's description.
// The enterprise trim retired every connector relay (Slack, GitHub, Linear), so no source has words:
// a saved rule's description falls back to its raw `source.event`.
export const EVENT_WORDS: Partial<Record<string, Record<string, string>>> = {}
