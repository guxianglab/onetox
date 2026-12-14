import type { TuiAgentConfig } from '../../../shared/agent-launch/catalog/tui-agent-config-types'

export type AgentTrustPreset = NonNullable<TuiAgentConfig['preflightTrust']>

// Prewrite workspace trust so first-launch menus cannot consume a drafted URL as input.
// Trust artifacts preserve the agent’s approval and sandbox policy. Every preset
// ('claude' | 'codex' | 'antigravity') belongs to a deleted agent, so no writer remains;
// existing trust files stay readable through their own modules.
