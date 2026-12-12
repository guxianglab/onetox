// Where each agent keeps its own MCP servers on this host, and how each file spells them.
import { join } from 'node:path'
import type { AgentMcpConfigDialect } from '../../../shared/mcp/agent-mcp-config-entry'

/** The agents whose own MCP config Orca reads, in the order merged rows name them. */
export const MCP_CONFIG_AGENTS = ['opencode'] as const
export type McpConfigAgent = (typeof MCP_CONFIG_AGENTS)[number]

export type AgentMcpConfigLocation = {
  agent: McpConfigAgent
  path: string
  format: 'json' | 'toml'
  /** A repo's own file is shared with the team, so Orca never moves servers out of it. */
  scope: 'user' | 'project'
}

export type AgentMcpConfigContext = {
  homeDir: string
  env: NodeJS.ProcessEnv
  platform: NodeJS.Platform
  /** `env` is one session's launch environment, not Orca's own. */
  forLaunch?: boolean
}

const envDir = (env: NodeJS.ProcessEnv, name: string): string | undefined =>
  env[name]?.trim() || undefined

const xdgConfigHome = (context: AgentMcpConfigContext): string =>
  envDir(context.env, 'XDG_CONFIG_HOME') ?? join(context.homeDir, '.config')

async function userFiles(agent: McpConfigAgent, context: AgentMcpConfigContext): Promise<string[]> {
  const { homeDir, env } = context
  switch (agent) {
    case 'opencode': {
      const dir = envDir(env, 'OPENCODE_CONFIG_DIR') ?? join(xdgConfigHome(context), 'opencode')
      const explicit = envDir(env, 'OPENCODE_CONFIG')
      return [
        join(dir, 'opencode.json'),
        join(dir, 'opencode.jsonc'),
        ...(explicit ? [explicit] : [])
      ]
    }
  }
}

function projectFiles(agent: McpConfigAgent, projectPath: string): string[] {
  switch (agent) {
    case 'opencode':
      return ['opencode.json', 'opencode.jsonc'].flatMap((name) => [
        join(projectPath, name),
        join(projectPath, '.opencode', name)
      ])
  }
}

const formatOf = (agent: McpConfigAgent): AgentMcpConfigLocation['format'] =>
  agent === 'codex' || agent === 'grok' ? 'toml' : 'json'

/** The agent's files in `projectPath`'s repo only. */
export function agentMcpProjectConfigLocations(
  agent: McpConfigAgent,
  projectPath: string
): AgentMcpConfigLocation[] {
  const format = formatOf(agent)
  return projectFiles(agent, projectPath).map((path) => ({
    agent,
    path,
    format,
    scope: 'project' as const
  }))
}

/** The agent's user files, plus its files in `projectPath`'s repo when one is given. */
export async function agentMcpConfigLocations(
  agent: McpConfigAgent,
  context: AgentMcpConfigContext,
  projectPath?: string
): Promise<AgentMcpConfigLocation[]> {
  const format = formatOf(agent)
  return [
    ...(await userFiles(agent, context)).map((path) => ({
      agent,
      path,
      format,
      scope: 'user' as const
    })),
    ...(projectPath ? agentMcpProjectConfigLocations(agent, projectPath) : [])
  ]
}

export type AgentMcpServerBlock = {
  /** The key path of the object holding the servers, by name. */
  path: string[]
  dialect: AgentMcpConfigDialect
}

/** Where in a parsed file the servers sit. */
export function agentMcpServerBlocks(
  location: AgentMcpConfigLocation,
  parsed: Record<string, unknown>,
  // No retained agent splits its user file per project; callers still pass the filter.
  _skipProject: (projectPath: string) => boolean
): AgentMcpServerBlock[] {
  switch (location.agent) {
    case 'opencode': {
      // 2.x nests servers under `mcp.servers`; 1.x keys them straight under `mcp`, where a 1.x
      // server named "servers" still carries its own `type`.
      const servers =
        typeof parsed.mcp === 'object' && parsed.mcp !== null && !Array.isArray(parsed.mcp)
          ? (parsed.mcp as Record<string, unknown>).servers
          : undefined
      const nested =
        typeof servers === 'object' && servers !== null && !Array.isArray(servers)
          ? (servers as Record<string, unknown>)
          : undefined
      return nested && typeof nested.type !== 'string'
        ? [{ path: ['mcp', 'servers'], dialect: 'opencode-v2' }]
        : [{ path: ['mcp'], dialect: 'opencode-v1' }]
    }
  }
}
