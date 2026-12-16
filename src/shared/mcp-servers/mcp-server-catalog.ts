// The servers "Add an MCP server" lists on desktop and phone: the vendors' MCP apps bots use, plus
// the two that bots reach through OneTox's own connectors instead (GitHub, Linear).
import { BOT_MCP_APPS, type BotMcpApp } from '../bots/bot-mcp-apps'

export type McpServerCatalogCategory = 'coding' | 'chat' | 'monitoring' | 'docs' | 'more'

export const MCP_SERVER_CATALOG_CATEGORIES: readonly McpServerCatalogCategory[] = [
  'coding',
  'chat',
  'monitoring',
  'docs',
  'more'
]

/** With `headers`, the server takes a token: Add opens Custom server prefilled instead of adding it. */
export type McpServerCatalogEntry = Omit<BotMcpApp, 'category' | 'composio'> & {
  category: McpServerCatalogCategory
  headers?: readonly { key: string; value: string }[]
}

// The bots' finer categories past the four named here (mail, sales, design) read as More.
const categoryOf = (category: BotMcpApp['category']): McpServerCatalogCategory =>
  MCP_SERVER_CATALOG_CATEGORIES.find((named) => named === category) ?? 'more'

function catalogEntry({ category, composio: _composio, ...app }: BotMcpApp): McpServerCatalogEntry {
  return { ...app, category: categoryOf(category) }
}

// Enterprise hard-slim build: the GitHub (api.githubcopilot.com) and Linear (mcp.linear.app)
// directory entries were removed — those vendors are reached through connectors, not the MCP
// directory, and no external SaaS endpoint is prefilled for them here.
export const MCP_SERVER_CATALOG: readonly McpServerCatalogEntry[] = BOT_MCP_APPS.map(catalogEntry)
