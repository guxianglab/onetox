// The host list's servers for an agent's terminal, added at spawn on the host that runs it. For a
// launch that starts no agent of a known CLI afresh, nothing changes.
import { createHash } from 'node:crypto'
import type { BotToolServer } from '../../../shared/bot-tools'
import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import { unwrapAgentCommandSlice } from '../../../shared/agent-launch/startup/agent-executable-args'
import {
  tokenizeStartupCommand,
  type AgentStartupShell
} from '../../../shared/agent-launch/startup/tui-agent-startup-shell'
import { MCP_TOKEN_ENV } from '../../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { mcpServerWorkspaceKeyOf } from '../../../shared/mcp-servers/mcp-servers'
import { botToolRelay, type BotToolRelay } from '../../bots/tool-relay/bot-tool-relay'
import { terminalServers } from './terminal-mcp-servers'
import { readBotToolsSnapshot } from '../../bots/bot-tools-file'
import type { McpHostListRead } from '../mcp-host-list-launch'
import { mcpHostListFolder } from '../mcp-host-list-folder'
import { agentOwnMcpConfig } from '../agent-own-mcp-server-names'
import { SessionMcpTools, withSessionMcpToolsEnv } from '../session-mcp-tools'
import { noteTerminalMcpDelivery } from '../mcp-agent-problems'
import {
  terminalMcpAdapterFor,
  terminalMcpExecutable,
  type TerminalMcpAdapter,
  type TerminalMcpDelivery
} from './terminal-mcp-adapters'
import { effectiveLaunchEnv, resolveAgentCommandCwd } from './terminal-mcp-delivery'

/** What a pane got, so a later change to the list can tell whether it still matches. */
export type TerminalMcpPaneLaunch = {
  agent: string
  /** The pane's workspace key in the list's Workspaces (null: none). */
  workspaceKey: string | null
  workspaceId: string | null
  /** Of the servers it was offered; null when its CLI couldn't take them, so no restart helps. */
  fingerprint: string | null
  /** Basename of the per-launch JSON file written for this pane, if any. */
  launchFile?: string
}

export type TerminalMcpLaunchInput = {
  launchAgent: TuiAgent | undefined
  command: string | undefined
  /** Mutated: the delivery's variables are added. */
  env: Record<string, string>
  /** Mutated: a variable the delivery sets is no longer deleted. */
  envToDelete: string[]
  shell: AgentStartupShell
  cwd: string | undefined
  worktreeId: string | undefined
  connectionId: string | undefined
  isFreshLaunch: boolean
}

type Deps = {
  relay?: Pick<BotToolRelay, 'grant'>
  hostFolder?: string
  /** How the host list is read; many panes share one read through it. */
  hostListRead?: McpHostListRead
}

type OfferedTools = { tools: SessionMcpTools; bridged: readonly BotToolServer[] }

/** Of what the pane runs: its servers as delivered, and the definitions behind its `orca mcp exec`
 *  bridges, whose command or saved env can change while the bridge entry stays the same. */
function fingerprintOf({ tools, bridged }: OfferedTools): string {
  return createHash('sha256')
    .update(JSON.stringify([tools.servers, tools.env, bridged]))
    .digest('hex')
}

/** The tools a pane with these settings would get now, before its agent's own same-named servers win. */
async function offeredTools(
  agent: string,
  workspaceId: string | null,
  deps: Deps
): Promise<OfferedTools> {
  const { bridged, ...host } = await terminalServers(agent, workspaceId, deps)
  if (host.servers.length === 0) {
    return { tools: SessionMcpTools.none, bridged }
  }
  const tools = await SessionMcpTools.for(
    deps.relay ?? botToolRelay,
    { bot: null, agent, terminal: true },
    { host }
  )
  return { tools, bridged }
}

type FingerprintedPane = Pick<TerminalMcpPaneLaunch, 'agent' | 'workspaceId'>

/**
 * The fingerprint each pane launched with these settings would have now, from one read of the host
 * list, shared by panes with the same settings; null when the list can't be read.
 */
export async function currentTerminalMcpFingerprints<Pane extends FingerprintedPane>(
  panes: readonly Pane[],
  deps: Deps = {}
): Promise<Map<Pane, string | null>> {
  const answers = new Map<Pane, string | null>()
  if (panes.length === 0) {
    return answers
  }
  const hostFolder = deps.hostFolder ?? mcpHostListFolder()
  // Fresh for each count: an edit made outside Orca moves no epoch, and a restart stops agents on it.
  const snapshot = await readBotToolsSnapshot(hostFolder).catch(() => null)
  const bySettings = new Map<string, Promise<string | null>>()
  for (const pane of panes) {
    const settings = JSON.stringify([pane.agent, pane.workspaceId])
    let answer = bySettings.get(settings)
    if (!answer) {
      answer =
        snapshot === null
          ? Promise.resolve(null)
          : offeredTools(pane.agent, pane.workspaceId, {
              ...deps,
              hostFolder,
              hostListRead: async () => snapshot
            }).then(fingerprintOf, () => null)
      bySettings.set(settings, answer)
    }
    answers.set(pane, await answer)
  }
  return answers
}

function adapterAndExecutable(
  input: TerminalMcpLaunchInput
): { adapter: TerminalMcpAdapter; executable: string; command: string } | null {
  const { command } = input
  if (!input.isFreshLaunch || input.connectionId || !command || !input.launchAgent) {
    return null
  }
  const adapter = terminalMcpAdapterFor(input.launchAgent)
  const executable = adapter
    ? terminalMcpExecutable(adapter, {
        servers: [],
        token: null,
        command,
        shell: input.shell,
        env: input.env,
        cwd: input.cwd
      })
    : null
  return adapter && executable ? { adapter, executable, command } : null
}

/**
 * Adds the host list's servers to an agent's fresh terminal launch: the command it runs and the
 * variables it gets. Answers the command and what the pane got, or none for a launch it leaves as
 * main would (a restore, an agent or command it doesn't know).
 */
export async function withTerminalMcpServers(
  input: TerminalMcpLaunchInput,
  deps: Deps = {}
): Promise<{ command: string | undefined; pane: TerminalMcpPaneLaunch | null }> {
  const unchanged = { command: input.command, pane: null }
  const found = adapterAndExecutable(input)
  if (!found) {
    return unchanged
  }
  const { adapter, executable, command } = found
  const workspaceId = input.worktreeId ?? null
  const pane = (fingerprint: string | null, launchFile?: string): TerminalMcpPaneLaunch => ({
    agent: adapter.agent,
    workspaceKey: workspaceId ? mcpServerWorkspaceKeyOf(workspaceId) : null,
    workspaceId,
    fingerprint,
    ...(launchFile ? { launchFile } : {})
  })
  let offered: OfferedTools
  try {
    offered = await offeredTools(adapter.agent, workspaceId, deps)
  } catch (error) {
    // A broken list never stops a terminal starting; its settings page shows the file's problem.
    console.warn(
      '[mcp-servers] the host list could not be read; this terminal starts without it',
      error
    )
    return unchanged
  }
  if (offered.tools.servers.length === 0) {
    return { command: input.command, pane: pane(fingerprintOf(offered)) }
  }
  const ownEnv = effectiveLaunchEnv({
    env: input.env,
    envToDelete: input.envToDelete
  })
  const commandSlice = unwrapAgentCommandSlice(command, input.shell)
  const resolvedCwd = resolveAgentCommandCwd(commandSlice, input.cwd)
  if (!resolvedCwd.ok) {
    return { command: input.command, pane: pane(null) }
  }
  const ownConfig = await agentOwnMcpConfig(adapter.agent, ownEnv, resolvedCwd.cwd ?? null)
  const { tools, skipped } = offered.tools.beside([
    ...ownConfig.names,
    ...ownConfig.bridged
  ])
  if (skipped.length > 0) {
    console.warn(
      `[mcp-servers] ${adapter.agent}'s own settings already have ${skipped.join(', ')}; this terminal uses those instead of Orca's`
    )
  }
  if (tools.servers.length === 0) {
    // Every offered server is shadowed by the agent's own config, so no stale fingerprint is recorded.
    return { command: input.command, pane: pane(null) }
  }
  const delivery = await adapter
    .deliver(
      {
        servers: tools.servers,
        token: tools.env[MCP_TOKEN_ENV] ?? null,
        command,
        shell: input.shell,
        env: input.env,
        envToDelete: input.envToDelete,
        cwd: resolvedCwd.cwd
      },
      executable
    )
    .catch((error: unknown): TerminalMcpDelivery => ({
      delivered: false,
      reason: `its launch config couldn’t be prepared (${String(error)})`,
      agentWide: false
    }))
  noteTerminalMcpDelivery(
    adapter.agent,
    delivery.delivered
      ? (delivery.problem ?? null)
      : delivery.agentWide
        ? delivery.reason
        : undefined
  )
  if (!delivery.delivered) {
    console.warn(
      `[mcp-servers] ${adapter.agent}'s terminal starts without Orca's servers: ${delivery.reason}`
    )
    return { command: input.command, pane: pane(null) }
  }
  const added = {
    ...relayEnv(input.env, input.envToDelete, tools, delivery.tokenInEnv),
    ...delivery.env
  }
  Object.assign(input.env, added)
  for (const key of Object.keys(added)) {
    const at = input.envToDelete.indexOf(key)
    if (at !== -1) {
      input.envToDelete.splice(at, 1)
    }
  }
  return {
    command: delivery.command ?? input.command,
    pane: pane(fingerprintOf(offered), delivery.launchFile)
  }
}

/**
 * What the relay needs in the CLI's env: loopback past any proxy (both spellings, the user's own
 * entries kept), and the token for a CLI that reads it from `ORCA_MCP_TOKEN`.
 */
function relayEnv(
  env: Readonly<Record<string, string>>,
  envToDelete: readonly string[],
  tools: SessionMcpTools,
  tokenInEnv: boolean
): Record<string, string> {
  if (!tools.relayed) {
    return {}
  }
  const given = (key: 'NO_PROXY' | 'no_proxy'): Record<string, string> => {
    const value = env[key] ?? (envToDelete.includes(key) ? undefined : process.env[key])
    return value === undefined ? {} : { [key]: value }
  }
  const merged = withSessionMcpToolsEnv({ ...given('NO_PROXY'), ...given('no_proxy') }, tools)
  const token = tools.env[MCP_TOKEN_ENV]
  return {
    NO_PROXY: merged.NO_PROXY!,
    no_proxy: merged.no_proxy!,
    ...(tokenInEnv && token ? { [MCP_TOKEN_ENV]: token } : {})
  }
}
