// What Add to <bot> and the MCP catalog share: the app categories, their names, and an app's one
// line, keyed by its id; the catalogs keep the English.
import { translate } from '@/i18n/i18n'
import type { BotAppCategory, BotMcpApp } from '../../../../../shared/bots/bot-mcp-apps'

export type { BotAppCategory }

export function botAppCategoryName(category: BotAppCategory): string {
  switch (category) {
    case 'coding':
      return translate('bots.apps.category.coding', 'Coding')
    case 'chat':
      return translate('bots.apps.category.chat', 'Chat')
    case 'monitoring':
      return translate('bots.apps.category.monitoring', 'Monitoring')
    case 'docs':
      return translate('bots.apps.category.docs', 'Docs and projects')
    case 'mail':
      return translate('bots.apps.category.mail', 'Mail and meetings')
    case 'sales':
      return translate('bots.apps.category.sales', 'Sales and support')
    case 'design':
      return translate('bots.apps.category.design', 'Design')
  }
}

/** An MCP app's one line: what the app does for the bot, before it is added, in the UI language. */
export function directAppLine(app: Pick<BotMcpApp, 'id' | 'line'>): string {
  return translate(`bots.apps.line.${app.id}`, app.line)
}

export function matchesAppQuery(query: string, ...texts: string[]): boolean {
  const needle = query.trim().toLocaleLowerCase()
  return !needle || texts.some((text) => text.toLocaleLowerCase().includes(needle))
}
