import { isTuiAgent } from '../agent-launch/catalog/tui-agent-config'
import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import type { GlobalSettings } from '../settings/global-settings-types'
import {
  ENTERPRISE_ALLOWED_TASK_PROVIDERS,
  getEnterpriseDisabledTuiAgents,
  isAgentAllowedByEnterprisePolicy,
  isTaskProviderAllowedByEnterprisePolicy
} from './enterprise-agent-allowlist'
import {
  getEnterpriseDefaultConfig,
  resolveEnterpriseAgentDefaultEnv
} from './enterprise-default-config'
import { resolveEnterpriseEdition, type EnterpriseEdition } from './enterprise-edition'

function mergeAgentDefaultEnv(
  enterpriseEnv: Partial<Record<TuiAgent, Record<string, string>>>,
  existingEnv: Partial<Record<TuiAgent, Record<string, string>>> | undefined
): Partial<Record<TuiAgent, Record<string, string>>> | undefined {
  const entries = Object.entries(enterpriseEnv)
  if (entries.length === 0) {
    return existingEnv
  }
  const merged: Partial<Record<TuiAgent, Record<string, string>>> = existingEnv
    ? { ...existingEnv }
    : {}
  for (const [agent, seed] of entries) {
    if (!isTuiAgent(agent) || !seed) {
      continue
    }
    merged[agent] = {
      ...seed,
      ...existingEnv?.[agent]
    }
  }
  return merged
}

export function applyEnterpriseDefaultSettings(
  base: GlobalSettings,
  edition: EnterpriseEdition = resolveEnterpriseEdition(),
  env: Readonly<Record<string, string | undefined>> | undefined = typeof process !== 'undefined'
    ? process.env
    : undefined
): GlobalSettings {
  if (edition !== 'enterprise') {
    return base
  }
  const defaults = getEnterpriseDefaultConfig(env)
  const defaultEnv = resolveEnterpriseAgentDefaultEnv(defaults)
  return {
    ...base,
    defaultTuiAgent: defaults.defaultTuiAgent,
    disabledTuiAgents: getEnterpriseDisabledTuiAgents('enterprise'),
    defaultTaskSource: ENTERPRISE_ALLOWED_TASK_PROVIDERS[0],
    visibleTaskProviders: [...ENTERPRISE_ALLOWED_TASK_PROVIDERS],
    giteaApiBaseUrl: defaults.gitea.apiBaseUrl ?? base.giteaApiBaseUrl,
    agentDefaultEnv: mergeAgentDefaultEnv(defaultEnv, base.agentDefaultEnv),
    automaticUpdateMode: 'off',
    automaticUpdates: false,
    checkAgentCliUpdates: false,
    showMobileButton: false,
    experimentalMobile: false,
    artifactSharingEnabled: false,
    agentSkillSharingEnabled: false,
    antigravityServerAutoUpdateEnabled: false,
    claudeOAuthUsageEnabled: false,
    claudeCodeThemeSync: false,
    claudeSubagentNavigationEnabled: false,
    browserClientHostedRemoteEnabled: false
  }
}

export function enforceEnterpriseSettingsPolicy(
  settings: GlobalSettings,
  edition: EnterpriseEdition = resolveEnterpriseEdition(),
  env: Readonly<Record<string, string | undefined>> | undefined = typeof process !== 'undefined'
    ? process.env
    : undefined
): GlobalSettings {
  if (edition !== 'enterprise') {
    return settings
  }
  const defaults = getEnterpriseDefaultConfig(env)
  const defaultEnv = resolveEnterpriseAgentDefaultEnv(defaults)
  const disabledSet = new Set<TuiAgent>([
    ...settings.disabledTuiAgents,
    ...getEnterpriseDisabledTuiAgents('enterprise')
  ])
  const defaultTuiAgent =
    isTuiAgent(settings.defaultTuiAgent) &&
    !isAgentAllowedByEnterprisePolicy(settings.defaultTuiAgent, 'enterprise')
      ? defaults.defaultTuiAgent
      : settings.defaultTuiAgent
  const filteredProviders = settings.visibleTaskProviders.filter((provider) =>
    isTaskProviderAllowedByEnterprisePolicy(provider, 'enterprise')
  )
  const visibleTaskProviders =
    filteredProviders.length > 0 ? filteredProviders : [...ENTERPRISE_ALLOWED_TASK_PROVIDERS]
  const defaultTaskSource = isTaskProviderAllowedByEnterprisePolicy(
    settings.defaultTaskSource,
    'enterprise'
  )
    ? settings.defaultTaskSource
    : visibleTaskProviders[0]!

  return {
    ...settings,
    defaultTuiAgent,
    disabledTuiAgents: [...disabledSet],
    defaultTaskSource,
    visibleTaskProviders,
    giteaApiBaseUrl:
      settings.giteaApiBaseUrl && settings.giteaApiBaseUrl.trim().length > 0
        ? settings.giteaApiBaseUrl
        : (defaults.gitea.apiBaseUrl ?? settings.giteaApiBaseUrl),
    agentDefaultEnv: mergeAgentDefaultEnv(defaultEnv, settings.agentDefaultEnv),
    automaticUpdateMode: 'off',
    automaticUpdates: false,
    checkAgentCliUpdates: false,
    showMobileButton: false,
    experimentalMobile: false,
    artifactSharingEnabled: false,
    agentSkillSharingEnabled: false,
    antigravityServerAutoUpdateEnabled: false,
    claudeOAuthUsageEnabled: false,
    claudeCodeThemeSync: false,
    claudeSubagentNavigationEnabled: false,
    browserClientHostedRemoteEnabled: false
  }
}
