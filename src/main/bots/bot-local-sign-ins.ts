// Whether this computer is signed in to the tools a bot works as its owner with: gh, and a Linear key.
import {
  GH_NOT_LOGGED_IN,
  isHostCommandMissing
} from '../git/command-runner/hosted-cli/github-cli-host-fallback'
import { ghExecFileAsync } from '../git/command-runner/hosted-cli/gh-exec-file'
import { extractExecError } from '../git/command-runner/process-capture/exec-error'

/** Whether gh is signed in on this computer, as the connectors view shows it. */
type GhSignIn = 'signed-in' | 'signed-out' | 'missing' | undefined

const GH_TOKEN_TIMEOUT_MS = 5_000
// Every connector surface shown at once reads it; an owner back from `gh auth login` sees it soon.
const GH_SIGN_IN_FRESH_MS = 15_000

let ghSignIn: { read: Promise<GhSignIn>; at: number } | null = null

async function askGhSignIn(): Promise<GhSignIn> {
  try {
    const { stdout } = await ghExecFileAsync(['auth', 'token'], { timeout: GH_TOKEN_TIMEOUT_MS })
    return stdout.trim() ? 'signed-in' : 'signed-out'
  } catch (error) {
    if (isHostCommandMissing(error, 'gh')) {
      return 'missing'
    }
    return GH_NOT_LOGGED_IN.test(extractExecError(error).stderr) ? 'signed-out' : undefined
  }
}

/** `gh auth token` reads the keyring (or GH_TOKEN) offline; a token means gh is signed in here. */
export function readGhSignIn(): Promise<GhSignIn> {
  const now = Date.now()
  if (!ghSignIn || now - ghSignIn.at >= GH_SIGN_IN_FRESH_MS) {
    ghSignIn = { read: askGhSignIn(), at: now }
  }
  return ghSignIn.read
}
