// Where an `orca://bot` link opens across every paired host, for the phone and the desktop alike.

/** What a link needs of a listed bot; each client keeps its own fuller bot. */
export type BotLinkBot = { id: string; name: string; folderWorkspaceId: string }

/**
 * One paired host's answer to "which bots do you have?"; `no-capability` is a host too old to list
 * them, `unreachable` one that never answered in time.
 */
export type BotLinkHostAnswer<B extends BotLinkBot = BotLinkBot, H extends string = string> = {
  hostId: H
  answer:
    | { kind: 'bots'; bots: readonly B[] }
    | { kind: 'no-capability' }
    | { kind: 'unreadable' }
    | { kind: 'unreachable' }
}

export type BotLinkMatch<B extends BotLinkBot = BotLinkBot, H extends string = string> = {
  hostId: H
  bot: B
}

export type BotLinkResolution<B extends BotLinkBot = BotLinkBot, H extends string = string> =
  | { kind: 'open'; match: BotLinkMatch<B, H> }
  // Bot ids are random per host, but any paired host decides what it lists: never guess between two.
  | { kind: 'pick'; matches: BotLinkMatch<B, H>[] }
  | { kind: 'update-needed'; hostIds: H[] }
  | { kind: 'missing' }
  // A silent host may be the one with the bot, so this outranks asking an old host to update.
  | { kind: 'unreachable'; hostIds: H[] }

/** Where `orca://bot/<botId>` opens, from every paired host's answer, in host order. */
export function resolveBotLink<B extends BotLinkBot, H extends string>(
  botId: string,
  answers: readonly BotLinkHostAnswer<B, H>[]
): BotLinkResolution<B, H> {
  const matches = answers.flatMap(({ hostId, answer }) =>
    answer.kind === 'bots'
      ? answer.bots.filter((bot) => bot.id === botId).map((bot) => ({ hostId, bot }))
      : []
  )
  if (matches.length === 1) {
    return { kind: 'open', match: matches[0] }
  }
  if (matches.length > 1) {
    return { kind: 'pick', matches }
  }
  const unreachableHostIds = answers
    .filter(({ answer }) => answer.kind === 'unreachable' || answer.kind === 'unreadable')
    .map(({ hostId }) => hostId)
  if (unreachableHostIds.length > 0) {
    return { kind: 'unreachable', hostIds: unreachableHostIds }
  }
  const oldHostIds = answers
    .filter(({ answer }) => answer.kind === 'no-capability')
    .map(({ hostId }) => hostId)
  return oldHostIds.length > 0
    ? { kind: 'update-needed', hostIds: oldHostIds }
    : { kind: 'missing' }
}
