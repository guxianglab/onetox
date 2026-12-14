import { homedir } from 'node:os'
import { applyWorkspaceTrustOnThisHost, launchedAgentHome } from './execution-host-workspace-trust'
import type { AgentTrustPreset } from './agent-trust-presets'
import { SHORT_AGENT_TRUST_WRITE_DEADLINE_MS } from './agent-trust-write-deadline'

export type AgentTrustLaunchContext = {
  /** The final spawn env, before the host's own process env. */
  env: Record<string, string | undefined> | undefined
  wslDistro: string | null
  /** SSH connection that runs the agent; null means this machine. */
  connectionId: string | null
}

export type AgentTrustSpawnFields = {
  agentWorkspaceTrust?: { workspacePath: string }
}

/** Best-effort trust on the execution host. Every preset belongs to a deleted agent, so this
 *  resolves to nothing and the agent asks for trust on first launch as it would without Orca. */
export async function applyAgentWorkspaceTrust(
  preset: AgentTrustPreset,
  workspacePath: string,
  context: AgentTrustLaunchContext
): Promise<AgentTrustSpawnFields> {
  if (context.connectionId) {
    // Forward to the relay so trust would be written on the agent’s host.
    return { agentWorkspaceTrust: { workspacePath } }
  }
  await applyWorkspaceTrustOnThisHost(preset, workspacePath, () => ({
    homes: [homedir(), context.env?.HOME, context.env?.USERPROFILE],
    agentHome: launchedAgentHome(context.env),
    deadlineMs: SHORT_AGENT_TRUST_WRITE_DEADLINE_MS
  }))
  return {}
}
