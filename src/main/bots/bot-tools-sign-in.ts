import type { RpcCallerIdentity } from '../runtime/rpc/callers/rpc-caller-identity'
// Signing a bot's own tool in: the agent's CLI names the page to open and waits on its own localhost
// callback, which a browser on another computer can't reach, so the address it ended on can be pasted back.
import { BotFailureError } from '../../shared/bots/bot-failure-copy'
import { readBotToolServers } from './bot-tools-file'
import { hasBotToolsCli, type BotToolsHome } from './bot-tools-host'
import { advanceBotToolsEpoch } from './bot-tools-revision'

export type BotToolSignInStatus = 'pending' | 'done' | 'failed' | 'none'

type SignIn = {
  /** Where it waits for the browser, so a pasted address goes only there. */
  callback: string | null
  status: Exclude<BotToolSignInStatus, 'none'>
}

// The latest sign-in per bot and tool; its CLI reports the outcome, so watching it runs nothing.
const signIns = new Map<string, SignIn>()
const signInKey = (botId: string, name: string) => `${botId}\0${name}`

function callbackOf(authorizationUrl: string | null): string | null {
  try {
    return authorizationUrl ? new URL(authorizationUrl).searchParams.get('redirect_uri') : null
  } catch {
    // A page with no callback of its own can't be finished by pasting.
    return null
  }
}

/** How the last sign-in this host started for the tool went; 'none' when it started none. */
export function botToolSignInStatus(botId: string, name: string): BotToolSignInStatus {
  return signIns.get(signInKey(botId, name))?.status ?? 'none'
}

/** Drops a removed tool's sign-in, or every one of a deleted bot's. */
export function forgetBotToolSignIns(botId: string, name?: string): void {
  for (const key of signIns.keys()) {
    if (name === undefined ? key.startsWith(`${botId}\0`) : key === signInKey(botId, name)) {
      signIns.delete(key)
    }
  }
}

/**
 * Starts a tool's browser sign-in and answers with the page to open once the CLI names it; the CLI
 * keeps waiting for the browser on this host. Null: the CLI opened the browser itself.
 */
export async function connectBotTool(
  botId: string,
  name: string,
  resolveCli: () => Promise<BotToolsHome>,
  _caller?: RpcCallerIdentity
): Promise<{ authorizationUrl: string | null }> {
  // Pending from the start, replacing any earlier try: the CLI can take seconds to name its page,
  // and a client waiting on this must not read an earlier try's outcome, or none, meanwhile.
  const signIn: SignIn = { callback: null, status: 'pending' }
  signIns.set(signInKey(botId, name), signIn)
  const started = resolveCli().then(async (cli) => ({
    folder: cli.folder,
    ...(await startLogin(cli, name))
  }))
  started.catch(() => {
    signIn.status = 'failed'
  })
  const { authorizationUrl, finished, folder } = await started
  signIn.callback = callbackOf(authorizationUrl)
  void finished.then(
    (signedIn) => {
      signIn.status = signedIn ? 'done' : 'failed'
      if (signedIn) {
        // Open chats of this bot start again at their next turn to pick the sign-in up.
        advanceBotToolsEpoch(folder)
      }
    },
    () => {
      signIn.status = 'failed'
    }
  )
  return { authorizationUrl }
}

/**
 * Finishes a sign-in whose browser ran on another computer: the address it ended on names this
 * host's callback, which only this host can reach.
 */
export async function finishBotToolSignIn(
  cli: Pick<BotToolsHome, 'botId'>,
  name: string,
  address: string
): Promise<void> {
  const signIn = signIns.get(signInKey(cli.botId, name))
  const callback = signIn?.status === 'pending' ? signIn.callback : null
  let url: URL
  try {
    url = new URL(address.trim())
  } catch {
    throw new BotFailureError('toolSignInAddressIncomplete')
  }
  const expected = callback ? new URL(callback) : null
  if (
    !expected ||
    url.origin !== expected.origin ||
    url.pathname !== expected.pathname ||
    !url.searchParams.get('code')
  ) {
    throw new BotFailureError('toolSignInAddressWrong')
  }
  const answer = await fetch(url, { redirect: 'manual' }).catch(() => null)
  if (!answer || answer.status >= 400) {
    throw new BotFailureError('toolSignInEnded')
  }
}

async function startLogin(
  cli: BotToolsHome,
  name: string
): Promise<{ authorizationUrl: string | null; finished: Promise<boolean> }> {
  const servers = await readBotToolServers(cli.folder)
  const server = servers.find((entry) => entry.name === name)
  if (!server) {
    throw new BotFailureError('toolNotFound', { name })
  }
  if ('url' in server && server.credential) {
    throw new BotFailureError('toolNeedsNoSignIn', { name })
  }
  if (!hasBotToolsCli(cli)) {
    throw new BotFailureError('toolSignInAgentUnsupported', { name })
  }
  // Only the removed Claude Code and Codex CLIs could drive a sign-in; none remains to run here.
  throw new BotFailureError('toolSignInAgentUnsupported', { name })
}
