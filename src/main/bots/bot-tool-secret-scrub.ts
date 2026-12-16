// Copies of a tool's saved values an older OneTox mirrored into the owner's Claude config, for signing
// tools in; Claude Code is removed, so nothing mirrors into its config any more.
import type { BotToolsCli } from './bot-tools-host'

/** Removes the bot's mirrored servers that hold header values; throws when Claude can't remove one. */
export async function scrubClaudeToolMirror(_cli: BotToolsCli): Promise<void> {
  // Claude Code is removed; there is no mirror left to scrub.
}

/** Cleanups per bot and Claude account: each account keeps its own copy, so another account's
 *  cleanup says nothing about this one. A failed cleanup runs again on the next call. */
export class ClaudeMirrorScrubs {
  private readonly running = new Map<string, Promise<void>>()
  private readonly clean = new Set<string>()

  constructor(
    private readonly scrub: (cli: BotToolsCli) => Promise<void> = scrubClaudeToolMirror
  ) {}

  async ensure(cli: BotToolsCli): Promise<void> {
    const key = `${cli.botId}\0${cli.accountHome ?? ''}`
    if (this.clean.has(key)) {
      return
    }
    let work = this.running.get(key)
    if (!work) {
      work = this.scrub(cli)
        .then(() => {
          this.clean.add(key)
        })
        .finally(() => this.running.delete(key))
      this.running.set(key, work)
    }
    await work
  }
}
