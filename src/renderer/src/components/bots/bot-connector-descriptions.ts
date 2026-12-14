import { useAppStore } from '@/store'
import { openBotConnectorsTab } from './bot-settings-open'
import type { Bot } from '../../../../shared/bot-types'

/** The bot page's Connectors tab; from inside Settings, which lists them too, the dialog only closes. */
export function manageConnectors(bot: Bot, entryKey?: string): void {
  if (useAppStore.getState().activeView !== 'settings') {
    openBotConnectorsTab(bot, entryKey)
  }
}
