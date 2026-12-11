import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import { TUI_AGENT_AUTO_PICK_ORDER } from '../agent-launch/catalog/tui-agent-selection'
import { TASK_PROVIDERS, type TaskProvider } from '../work-items/task-providers'
import { resolveEnterpriseEdition, type EnterpriseEdition } from './enterprise-edition'

export const ENTERPRISE_ALLOWED_TUI_AGENTS = [
  'opencode',
  'opencode2',
  'dsh'
] as const satisfies readonly TuiAgent[]

const ALLOWED_TUI_AGENT_SET = new Set<TuiAgent>(ENTERPRISE_ALLOWED_TUI_AGENTS)

export const ENTERPRISE_ALLOWED_TASK_PROVIDERS = [
  'gitlab'
] as const satisfies readonly TaskProvider[]

const ALLOWED_TASK_PROVIDER_SET = new Set<TaskProvider>(ENTERPRISE_ALLOWED_TASK_PROVIDERS)

export function isAgentAllowedByEnterprisePolicy(
  agent: TuiAgent,
  edition: EnterpriseEdition = resolveEnterpriseEdition()
): boolean {
  return edition !== 'enterprise' || ALLOWED_TUI_AGENT_SET.has(agent)
}

export function getEnterpriseDisabledTuiAgents(
  edition: EnterpriseEdition = resolveEnterpriseEdition()
): TuiAgent[] {
  if (edition !== 'enterprise') {
    return []
  }
  return TUI_AGENT_AUTO_PICK_ORDER.filter((agent) => !ALLOWED_TUI_AGENT_SET.has(agent))
}

export function isTaskProviderAllowedByEnterprisePolicy(
  provider: TaskProvider,
  edition: EnterpriseEdition = resolveEnterpriseEdition()
): boolean {
  return edition !== 'enterprise' || ALLOWED_TASK_PROVIDER_SET.has(provider)
}

export function getEnterpriseAllowedTaskProviders(
  edition: EnterpriseEdition = resolveEnterpriseEdition()
): TaskProvider[] {
  return edition === 'enterprise' ? [...ENTERPRISE_ALLOWED_TASK_PROVIDERS] : [...TASK_PROVIDERS]
}
