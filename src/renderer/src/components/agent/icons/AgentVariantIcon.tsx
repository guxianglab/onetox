import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'

export function AgentVariantIcon({
  agent,
  size = 16,
  className
}: {
  agent: TuiAgent
  size?: number
  className?: string
}): React.JSX.Element {
  // Variants launched through their base agent (claude-agent-teams) are gone; every remaining agent owns its logo.
  return <AgentIcon agent={agent} size={size} className={className} />
}
