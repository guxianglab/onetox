// Removing a bot's tools from the host: the tools file entry goes. Only the removed Claude Code and
// Codex CLIs held a CLI sign-in to sign out.
import { rm } from 'node:fs/promises'
import { changeBotToolServers } from './bot-tools-file'
import type { BotToolsHome } from './bot-tools-host'

export async function removeBotTool(cli: BotToolsHome, name: string): Promise<void> {
  await changeBotToolServers(cli.folder, (current) =>
    current.filter((server) => server.name !== name)
  )
}

/** A deleted bot's sign-in folder; its tool file goes with its home folder. */
export async function forgetBotTools(cli: BotToolsHome): Promise<void> {
  await rm(cli.signInFolder, { recursive: true, force: true })
}
