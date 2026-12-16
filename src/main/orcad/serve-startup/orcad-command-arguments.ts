import type { OrcadOptions } from './orcad-start-contract'
import { getServeOptionValidationError } from '../../../shared/remote-runtime/serve-supervisor/serve-option-validation'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { WEB_CLIENT_INDEX_FILENAME } from '../../../shared/web-client/bundled-web-client-root'

export const ORCAD_USAGE = `orcad — the OneTox runtime served without Electron.

Usage: orcad [options]

Options:
  --json                   Print the one-line server readiness JSON to stdout.
  --recipe-json            Print only the VM recipe line; requires --project-root.
  --project-root <dir>     Existing absolute project directory for --recipe-json.
  --web-client-root <dir>  Serve the browser client from this directory (holds web-index.html).
  --version, -v            Print the server version and exit without starting the server.
  --help, -h               Print this text and exit without starting the server.
  --reclaim-stale-lock [--yes]
                           Without starting the server, check whether this data root's
                           instance lock belongs to an orcad that stopped (same host,
                           an earlier boot, nothing answering) and, with --yes, clear it.

Environment:
  ORCA_USER_DATA           Data directory for this instance's profile and state.

Network access isn't available in this build: orcad answers its local IPC only, and
client pairing is retired. The former network and pairing flags (--port, --bind,
--pairing-address, --allow-public, --refuse-public, --no-pairing, --mobile-pairing,
--grant-desktop-control) are accepted and ignored, so a service unit written for an
older build still boots; each ignored flag prints a warning.
`

type OrcadCommandArguments = OrcadOptions & { help?: boolean; version?: boolean }

/** Retired network/pairing flags: accepted and ignored so older service units still boot. */
const RETIRED_VALUE_FLAGS = new Set(['--port', '--bind', '--pairing-address'])
const RETIRED_BOOLEAN_FLAGS = new Set([
  '--allow-public',
  '--refuse-public',
  '--no-pairing',
  '--mobile-pairing',
  '--grant-desktop-control'
])

/** Value-taking flags consume the next token even if it resembles another flag. */
export function parseArgs(argv: string[]): OrcadCommandArguments {
  const options: OrcadCommandArguments = {}
  const ignored: string[] = []
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg === '--version' || arg === '-v') {
      options.version = true
    } else if (arg === '--json') {
      options.json = true
    } else if (arg === '--recipe-json') {
      options.recipeJson = true
    } else if (arg === '--project-root') {
      const value = argv[i + 1]
      if (!value) {
        throw new Error('--project-root expects a value')
      }
      options.projectRoot = value
      i += 1
    } else if (arg === '--web-client-root') {
      const value = argv[i + 1]
      if (!value) {
        throw new Error('--web-client-root expects a value')
      }
      options.webClientRoot = value
      i += 1
    } else if (RETIRED_VALUE_FLAGS.has(arg)) {
      // A value-taking retired flag consumes its value, as it always did.
      const value = argv[i + 1]
      if (value !== undefined && !value.startsWith('--')) {
        i += 1
      }
      if (!ignored.includes(arg)) {
        ignored.push(arg)
      }
    } else if (RETIRED_BOOLEAN_FLAGS.has(arg)) {
      if (!ignored.includes(arg)) {
        ignored.push(arg)
      }
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  for (const flag of ignored) {
    console.warn(
      `[orcad] ${flag} is ignored: network serving and pairing are not available in this build (local IPC only).`
    )
  }
  const validationError = getServeOptionValidationError({
    recipeJson: options.recipeJson === true,
    projectRoot: options.projectRoot
  })
  if (validationError) {
    throw new Error(validationError)
  }
  return options
}

/** Reject web roots without an index before pairing can advertise a broken URL. */
export function resolveOrcadWebClientRoot(
  requested: string | undefined,
  warn: (message: string) => void = console.warn
): string | undefined {
  if (!requested) {
    return undefined
  }
  const root = resolve(requested)
  if (!existsSync(join(root, WEB_CLIENT_INDEX_FILENAME))) {
    warn(`[orcad] no ${WEB_CLIENT_INDEX_FILENAME} in ${root}; serving without the browser client`)
    return undefined
  }
  return root
}
