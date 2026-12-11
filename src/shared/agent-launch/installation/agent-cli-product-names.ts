import type { AgentCliUpdateAgent } from './agent-cli-update'

/** The product the user installed, as its own docs name it; desktop and phone translate from these. */
export const AGENT_CLI_PRODUCT_NAMES: Record<AgentCliUpdateAgent, string> = {
  opencode: 'OpenCode',
  opencode2: 'OpenCode 2',
  dsh: 'DeepSeek Harness'
}
