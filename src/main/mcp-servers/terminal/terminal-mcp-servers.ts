// The servers a terminal pane of an agent gets from the host list, shaped for its CLI before relay
// addresses are filled in: saved env behind `orca mcp exec` on this host.
import { access } from 'node:fs/promises'
import type { BotToolServer } from '../../../shared/bot-tools'
import { mcpServerWorkspaceKeyOf } from '../../../shared/mcp-servers/mcp-servers'
import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { thisAppOrcaCliLauncher } from '../../cli/launchers/this-app-orca-cli-launcher'
import {
  mcpServerEntriesForLaunch,
  type McpHostListRead,
  type McpLaunchEntry
} from '../mcp-host-list-launch'
import { mcpHostListFolder } from '../mcp-host-list-folder'

const WINDOWS_CMD_SHIMS = new Set(['npx', 'npm', 'pnpm', 'pnpx', 'yarn'])
const CMD_SPECIAL = /[&|<>^()%]/g

/**
 * An argument for `cmd /c <shim>`: cmd reads an unquoted one twice (its own line, then the shim's
 * quoted one as it is, so that is left alone.
 */
function cmdShimArgument(arg: string): string {
  return arg === '' || /[\s"]/.test(arg) ? arg : arg.replace(CMD_SPECIAL, '^^^$&')
}

/** The `orca` launcher this host's terminals run, and the user data it names its Orca by; null when
 *  this host has none to run (a dev serve never installs one). */
async function orcaCliLauncher(): Promise<{ launcher: string; userDataPath: string } | null> {
  if (!hasAppEnvironment()) {
    return null
  }
  const userDataPath = getAppEnvironment().getPath('userData')
  const launcher = thisAppOrcaCliLauncher(userDataPath)
  const found = launcher
    ? await access(launcher).then(
        () => true,
        () => false
      )
    : false
  return launcher && found ? { launcher, userDataPath } : null
}

/**
 * A command server with saved env as `orca mcp exec <id>`: the CLI fetches the env from the running
 * Orca and execs the real command, so no saved value sits in the agent's config, argv or env.
 * `ORCA_USER_DATA_PATH` is named outright since agents start servers with a trimmed environment.
 */
function throughOrcaExec(
  entry: McpLaunchEntry,
  launch: { agent: string; workspaceId: string | null },
  cli: { launcher: string; userDataPath: string } | null
): BotToolServer | null {
  const { server } = entry
  if ('url' in server || Object.keys(server.env ?? {}).length === 0) {
    return server
  }
  if (!entry.id || !cli) {
    return null
  }
  const args = [
    'mcp',
    'exec',
    entry.id,
    '--agent',
    launch.agent,
    ...(launch.workspaceId ? ['--workspace', launch.workspaceId] : ['--outside-workspace'])
  ]
  // A dev build's Windows launcher is a .cmd, which Node-based agents can only start through cmd.
  const viaCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cli.launcher)
  return {
    name: server.name,
    command: viaCmd ? 'cmd' : cli.launcher,
    args: viaCmd ? ['/c', cli.launcher, ...args.map(cmdShimArgument)] : args,
    env: { ORCA_USER_DATA_PATH: cli.userDataPath }
  }
}

/**
 * The servers a pane of `agent` gets, shaped for a terminal. A command server Orca runs once for
 * every session stays as it is here: SessionMcpTools points the agent at it through the relay.
 */
export async function terminalServers(
  agent: string,
  workspaceId: string | null,
  deps: { hostFolder?: string; hostListRead?: McpHostListRead }
): Promise<{
  folder: string
  servers: BotToolServer[]
  sharedProcesses: ReadonlyMap<string, string>
  bridged: BotToolServer[]
}> {
  const folder = deps.hostFolder ?? mcpHostListFolder()
  const key = workspaceId ? mcpServerWorkspaceKeyOf(workspaceId) : null
  const { entries, sharedProcesses } = await mcpServerEntriesForLaunch(
    agent,
    { key },
    folder,
    deps.hostListRead
  )
  const shared = (server: BotToolServer): boolean => sharedProcesses.has(server.name)
  const savedEnv = (server: BotToolServer): boolean =>
    !('url' in server) && !shared(server) && Object.keys(server.env ?? {}).length > 0
  const needsOrca = entries.some(({ server }) => savedEnv(server))
  const cli = needsOrca ? await orcaCliLauncher() : null
  const bridged: BotToolServer[] = []
  const servers = entries.flatMap((entry) => {
    const { server } = entry
    const shaped = shared(server)
      ? server
      : throughOrcaExec(entry, { agent, workspaceId }, cli)
    if (shaped && shaped !== server) {
      bridged.push(server)
    }
    return shaped ? [shaped] : []
  })
  return { folder, servers, sharedProcesses, bridged }
}
