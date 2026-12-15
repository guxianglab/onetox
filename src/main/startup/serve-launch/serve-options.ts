import {
  getServeFlagTypoError,
  getServeOptionValidationError
} from '../../../shared/remote-runtime/serve-supervisor/serve-option-validation'
import { isCliSwitchValueOn } from '../../../shared/cli/cli-argument-boundary'

export type ServeOptions = {
  json: boolean
  recipeJson: boolean
  projectRoot: string | null
}

// The websocket network face and the pairing stack are retired in this build: orca serve answers
// its local IPC only. These flags fed that face; refuse them instead of silently ignoring them.
const RETIRED_NETWORK_FLAGS = [
  '--port',
  '--serve-port',
  '--bind',
  '--serve-bind',
  '--pairing-address',
  '--serve-pairing-address',
  '--no-pairing',
  '--serve-no-pairing',
  '--mobile-pairing',
  '--serve-mobile-pairing',
  '--grant-desktop-control',
  '--serve-grant-desktop-control',
  '--allow-public',
  '--serve-allow-public',
  '--refuse-public',
  '--serve-refuse-public'
] as const

function optionsBeforeTerminator(argv: readonly string[]): readonly string[] {
  const terminatorIndex = argv.indexOf('--')
  return terminatorIndex === -1 ? argv : argv.slice(0, terminatorIndex)
}

function optionName(token: string): string {
  const equalsIndex = token.indexOf('=')
  return equalsIndex === -1 ? token : token.slice(0, equalsIndex)
}

function lastBooleanValue(
  argv: readonly string[],
  flags: readonly string[],
  // CLI boolean flags are true only in bare form; `--flag=...` is a string value.
  isAssignedValueOn: (value: string) => boolean = () => false
): boolean {
  const flagNames = new Set(flags)
  let value = false
  for (const token of argv) {
    const name = optionName(token)
    if (!flagNames.has(name)) {
      continue
    }
    value = name === token || isAssignedValueOn(token.slice(name.length + 1))
  }
  return value
}

function valueAfter(argv: readonly string[], flags: readonly string[]): string | null {
  const flagNames = new Set(flags)
  let value: string | null = null
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!
    const name = optionName(token)
    if (!flagNames.has(name)) {
      continue
    }
    const equalsIndex = token.indexOf('=')
    if (equalsIndex !== -1) {
      value = token.slice(equalsIndex + 1) || null
      continue
    }
    const next = argv[index + 1]
    if (next !== undefined && !next.startsWith('--')) {
      value = next
      index += 1
    }
  }
  return value
}

/** Parse and validate the serve options shared by direct CLI and Electron startup paths. */
export function getServeOptions(argv: readonly string[]): ServeOptions {
  const optionsArgv = optionsBeforeTerminator(argv)
  const retired = optionsArgv.filter((token) =>
    (RETIRED_NETWORK_FLAGS as readonly string[]).includes(optionName(token))
  )
  if (retired.length > 0) {
    throw new Error(
      `${retired.join(', ')}: network access isn't available in this build of Orca. ` +
        'orca serve answers its local IPC only; websocket serving and client pairing are retired.'
    )
  }
  const typoError = getServeFlagTypoError(optionsArgv)
  if (typoError) {
    throw new Error(typoError)
  }

  const options: ServeOptions = {
    // Read like the CLI's global switches, so `--json=false` is off.
    json: lastBooleanValue(optionsArgv, ['--serve-json', '--json'], isCliSwitchValueOn),
    recipeJson: lastBooleanValue(optionsArgv, ['--serve-recipe-json', '--recipe-json']),
    projectRoot: valueAfter(optionsArgv, ['--serve-project-root', '--project-root'])
  }
  const validationError = getServeOptionValidationError(options)
  if (validationError) {
    throw new Error(validationError)
  }
  return options
}
