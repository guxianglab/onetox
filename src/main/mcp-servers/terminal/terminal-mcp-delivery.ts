// What the terminal adapters share: the launch they shape servers for, how a CLI's config names the
// relay token, the per-launch config file, and the checks a CLI must pass before its route is used.
import { isAbsolute, resolve } from 'node:path'
import type { BotToolServer } from '../../../shared/bot-tools'
import {
  findAgentExecutableIndex,
  isAgentExecutableToken,
  withArgsAfterAgentExecutable,
  type UnwrappedAgentCommandSlice
} from '../../../shared/agent-launch/startup/agent-executable-args'
import {
  quoteStartupArg,
  type AgentStartupShell
} from '../../../shared/agent-launch/startup/tui-agent-startup-shell'
import { overlayEnvironmentVariables } from '../../../shared/shell/launch/environment-overlay'
import { RELAY_AUTHORIZATION } from './codex-terminal-mcp-args'
import {
  terminalMcpCliSupports,
  type TerminalMcpCliRequirement
} from './terminal-mcp-cli-support'
import { writeTerminalMcpLaunchFile } from './terminal-mcp-launch-files'

const WINDOWS_CMD_SHIMS = new Set(['npx', 'npm', 'pnpm', 'pnpx', 'yarn'])
const CMD_SPECIAL = /[&|<>^()%]/g

/**
 * An argument for `cmd /c <shim>`: cmd reads an unquoted one twice (its own line, then the shim's
 * quoted one as it is, so that is left alone.
 */
function cmdShimArgument(arg: string): string {
  return arg === '' || /[\s"]/.test(arg) ? arg : arg.replace(CMD_SPECIAL, '^^^$&')
}

/** A command server's program and args as a CLI that starts it with Node's spawn can run it. */
function cmdShimmedCommand(
  server: { command: string; args: readonly string[] },
  platform: NodeJS.Platform
): { command: string; args: string[] } {
  const shim = platform === 'win32' && WINDOWS_CMD_SHIMS.has(server.command.toLowerCase())
  return shim
    ? { command: 'cmd', args: ['/c', server.command, ...server.args.map(cmdShimArgument)] }
    : { command: server.command, args: [...server.args] }
}

/** One terminal launch, with the servers it gets already shaped for a terminal. */
export type TerminalMcpLaunch = {
  /** Relayed ones carry `RELAY_AUTHORIZATION`; command servers with saved env run through `orca mcp exec`. */
  servers: readonly BotToolServer[]
  /** The relay token, when one of `servers` goes through the relay. */
  token: string | null
  command: string
  shell: AgentStartupShell
  /** The spawn's env so far, read only. */
  env: Readonly<Record<string, string>>
  /** What the spawn drops from the env its provider adds (this process's own). */
  envToDelete?: readonly string[]
  cwd: string | undefined
}

/** How one agent's CLI takes servers for one run. */
export type TerminalMcpAdapter = {
  /** The agent the host list's switches name. */
  agent: string
  /** The CLI's executable names, for the launch command's agent token. */
  executables: readonly string[]
  /** Set when `executables` name a launcher whose subcommand runs the CLI: its args go after the
   *  subcommand, and the CLI it runs is the one checked. */
  launcher?: { subcommand: string; runs: string }
  deliver(launch: TerminalMcpLaunch, executable: string): Promise<TerminalMcpDelivery>
}

export type TerminalMcpDelivery =
  | {
      delivered: true
      command?: string
      /** Set in the spawn's env. */
      env?: Record<string, string>
      /** The CLI reads the token from `ORCA_MCP_TOKEN` in its env. */
      tokenInEnv: boolean
      /** Basename of the per-launch JSON file written under `mcp-terminal-launch`, if any. */
      launchFile?: string
      /** Why some of its servers didn't make it, for every launch of this CLI (too old for them). */
      problem?: string
    }
  | {
      delivered: false
      reason: string
      /** True when it holds for every launch of this CLI (too old, refused), not just this one. */
      agentWide: boolean
    }

export const skip = (reason: string, agentWide = false): TerminalMcpDelivery => ({
  delivered: false,
  reason,
  agentWide
})

export const platformOf = (): NodeJS.Platform => process.platform

/** The server with the relay token written in, for a CLI that reads its config verbatim. */
export function withLiteralToken(server: BotToolServer, token: string | null): BotToolServer {
  if (!('url' in server) || !server.headers || !token) {
    return server
  }
  return {
    ...server,
    headers: Object.fromEntries(
      Object.entries(server.headers).map(([name, value]) => [
        name,
        value === RELAY_AUTHORIZATION ? `Bearer ${token}` : value
      ])
    )
  }
}

/** The relay header in a CLI's own variable syntax. */
export function withTokenReference(server: BotToolServer, reference: string): BotToolServer {
  if (!('url' in server) || !server.headers) {
    return server
  }
  return {
    ...server,
    headers: Object.fromEntries(
      Object.entries(server.headers).map(([name, value]) => [
        name,
        value === RELAY_AUTHORIZATION ? `Bearer ${reference}` : value
      ])
    )
  }
}

export function shimmed(server: BotToolServer, platform: NodeJS.Platform): BotToolServer {
  return 'url' in server ? server : { ...server, ...cmdShimmedCommand(server, platform) }
}

/** A launch file's path as the agent opens it. */
export async function launchFilePath(
  launch: TerminalMcpLaunch,
  agent: string,
  config: unknown
): Promise<string | null> {
  return launchTextFilePath(launch, agent, 'json', `${JSON.stringify(config, null, 2)}\n`)
}

/** `launchFilePath` for a file of any kind (a Pi extension's source). */
export async function launchTextFilePath(
  launch: TerminalMcpLaunch,
  agent: string,
  extension: string,
  contents: string
): Promise<string | null> {
  return writeTerminalMcpLaunchFile(agent, contents, extension)
}

/** Basename of a launch file path for tracking live references. */
export function launchFileBasename(path: string | null): string | undefined {
  return path?.split(/[\\/]/).pop() || undefined
}

export function withArgs(
  launch: TerminalMcpLaunch,
  executables: readonly string[],
  args: readonly string[],
  subcommand?: string
): string | null {
  return withArgsAfterAgentExecutable(
    launch.command,
    launch.shell,
    (tokens, shell) =>
      findAgentExecutableIndex(tokens, shell, (token) =>
        isAgentExecutableToken(token, executables)
      ),
    args.map((arg) => ` ${quoteStartupArg(arg, launch.shell)}`).join(''),
    subcommand
  )
}

export const NOT_PLAIN = 'its launch command isn’t a plain call of the CLI'

/** The env the CLI will run with: process env overlaid by launch env, with `envToDelete` removed. */
export function effectiveLaunchEnv(
  launch: Pick<TerminalMcpLaunch, 'env' | 'envToDelete'>
): Record<string, string> {
  const base: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      base[key] = value
    }
  }
  const merged = overlayEnvironmentVariables(base, launch.env, process.platform)
  if (launch.envToDelete?.length) {
    if (process.platform === 'win32') {
      const deleted = new Set(launch.envToDelete.map((key) => key.toUpperCase()))
      for (const key of Object.keys(merged)) {
        if (deleted.has(key.toUpperCase())) {
          delete merged[key]
        }
      }
    } else {
      for (const key of launch.envToDelete) {
        delete merged[key]
      }
    }
  }
  return merged
}

/** A skip unless the CLI meets `requirement`; agent-wide only when it's proven too old. */
export async function cliRefusal(
  launch: TerminalMcpLaunch,
  executable: string,
  requirement: TerminalMcpCliRequirement,
  tooOld: string
): Promise<TerminalMcpDelivery | null> {
  const fact = await terminalMcpCliSupports(
    executable,
    requirement,
    effectiveLaunchEnv(launch),
    launch.cwd
  )
  return fact === 'supported'
    ? null
    : fact === 'unsupported'
      ? skip(tooOld, true)
      : skip('its CLI’s options couldn’t be checked in time')
}

/** Resolves the effective cwd after any setup `cd` prefixes; `{ ok: false }` when unresolvable. */
export function resolveAgentCommandCwd(
  slice: UnwrappedAgentCommandSlice,
  baseCwd: string | undefined
): { ok: true; cwd: string | undefined } | { ok: false } {
  if (slice.unsafeSetupDir) {
    return { ok: false }
  }
  let cwd = baseCwd
  for (const dir of slice.setupDirs) {
    if (isAbsolute(dir)) {
      cwd = dir
    } else if (cwd) {
      cwd = resolve(cwd, dir)
    } else {
      return { ok: false }
    }
  }
  return { ok: true, cwd }
}
