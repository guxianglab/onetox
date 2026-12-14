// A bot's connectors as one list: each Feishu / Lark app it is linked to, Webhooks, and the apps it
// has as tools. The desktop and the phone both list these rows, each from what its own reads say.
import { botLarkApps, type Bot, type BotLarkLink } from '../bot-types'
import type { BotOwnTool, BotToolProblem } from '../bot-tools'
import { BOT_MCP_APPS, type BotMcpApp } from './bot-mcp-apps'
import { botToolSubtitle, botToolTitle, isBotUrlTool } from './bot-tool-labels'
import {
  botConnectorTitles,
  type BotConnectorTitle,
  type BotConnectorTitleParts
} from './bot-connector-titles'

/** A tool as each side reads it; the phone's sign-in carries only its state. */
type AppTool = Pick<BotOwnTool, 'name' | 'detail' | 'remote' | 'keyMissing'> & {
  signIn?: { state: NonNullable<BotOwnTool['signIn']>['state'] }
}

/** One remote tool as an app: `app` when it is one Add to <bot> lists, else added by URL. */
export type BotToolApp<Tool extends AppTool = BotOwnTool> = {
  tool: Tool
  app: BotMcpApp | null
  /** What the host's check says is wrong, for the bot's current agent; undefined: all is well. */
  problem: BotToolProblem | undefined
}

type UntitledEntry<Tool extends AppTool> = { key: string; needsOwner: boolean } & (
  | { kind: 'lark'; lark: BotLarkLink }
  | { kind: 'webhooks' }
  /** An app the bot has as a tool: one Add to <bot> lists, or one added by URL. */
  | ({ kind: 'app' } & BotToolApp<Tool>)
)

/** One row; its title tells it from the bot's other rows of the same service. */
export type BotConnectorEntry<Tool extends AppTool = BotOwnTool> = UntitledEntry<Tool> & {
  title: BotConnectorTitle
}

/** What each side's reads say of the bot's services, as the list needs it. */
export type BotConnectorFacts<Tool extends AppTool> = {
  larkNeedsOwner: (app: BotLarkLink) => boolean
  /** Null until read. */
  tools: {
    own: readonly Tool[]
    problems: Readonly<Record<string, BotToolProblem>>
  } | null
  words: { webhooks: string; titleSeparator: string }
}

type ConnectorBot = Pick<Bot, 'larkApps'>

// URL servers other than Composio's own session router: the retired integration's servers stay in
// old tools files but are not the bot's app rows.
export function isBotAppTool(tool: AppTool): boolean {
  return (
    isBotUrlTool(tool) &&
    !/^https:\/\/backend\.composio\.dev\/tool_router\/([\w-]+)\/mcp$/.test(tool.detail)
  )
}

/** Saved values go through Orca's relay, so neither Orca nor its agent's CLI signs in. */
export function botToolAppSignsIn({
  tool,
  app
}: Pick<BotToolApp<AppTool>, 'tool' | 'app'>): boolean {
  return app?.signIn !== 'none' && (tool.signIn !== undefined || tool.remote)
}

export function botToolAppsOf<Tool extends AppTool>(
  own: readonly Tool[],
  problems: Readonly<Record<string, BotToolProblem>>
): BotToolApp<Tool>[] {
  return own.filter(isBotAppTool).map((tool) => ({
    tool,
    app: BOT_MCP_APPS.find((app) => app.id === tool.name) ?? null,
    problem: problems[tool.name]
  }))
}

/** Signing in again, entering a missing key, or fixing a server that won't start is the owner's to do. */
function botToolAppNeedsOwner({ tool, problem }: BotToolApp<AppTool>): boolean {
  if (tool.signIn) {
    return tool.signIn.state !== 'signed-in'
  }
  if (tool.keyMissing) {
    return true
  }
  return problem?.kind === 'sign-in' || problem?.kind === 'failed'
}

/** The list itself, in the order both sides draw it. */
export function botConnectorEntries<Tool extends AppTool>(
  bot: ConnectorBot,
  facts: BotConnectorFacts<Tool>
): BotConnectorEntry<Tool>[] {
  const { words } = facts
  const entries: UntitledEntry<Tool>[] = []
  const parts: BotConnectorTitleParts[] = []
  const add = (entry: UntitledEntry<Tool>, title: Omit<BotConnectorTitleParts, 'key'>) => {
    entries.push(entry)
    parts.push({ key: entry.key, ...title })
  }
  for (const app of botLarkApps(bot)) {
    add(
      {
        kind: 'lark',
        key: `lark:${app.appId}`,
        lark: app,
        needsOwner: facts.larkNeedsOwner(app)
      },
      { service: 'Lark', place: app.botName ?? app.tenantName }
    )
  }
  // Shown once the bot has a hook; its row hides itself until then.
  add({ kind: 'webhooks', key: 'webhooks', needsOwner: false }, { service: words.webhooks })
  for (const app of facts.tools ? botToolAppsOf(facts.tools.own, facts.tools.problems) : []) {
    add(
      { kind: 'app', key: `app:${app.tool.name}`, ...app, needsOwner: botToolAppNeedsOwner(app) },
      {
        service: app.app?.name ?? botToolTitle(app.tool.name),
        hints: [botToolSubtitle(app.tool)]
      }
    )
  }
  const titles = botConnectorTitles(parts, words.titleSeparator)
  return entries.map((entry) => ({ ...entry, title: titles.get(entry.key)! }))
}
