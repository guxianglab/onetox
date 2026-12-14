import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import { ENTERPRISE_ALLOWED_TUI_AGENTS } from './enterprise-agent-allowlist'

export type EnterprisePresetMcpServer = {
  name: string
  command?: string
  args?: readonly string[]
  url?: string
  env?: Readonly<Record<string, string>>
}

export type EnterpriseDefaultConfig = {
  gateway: {
    baseUrl: string | null
    defaultModel: string | null
    apiKeyEnvVar: string
  }
  gitea: {
    apiBaseUrl: string | null
  }
  lark: {
    openApiBaseUrl: string | null
    accountsBaseUrl: string | null
    defaultAppId: string | null
  }
  pluginMarketplace: {
    internalGitUrl: string | null
    internalGitRef: string
  }
  skills: {
    internalRepoUrl: string | null
  }
  mcpServers: {
    presetServers: readonly EnterprisePresetMcpServer[]
  }
  defaultTuiAgent: TuiAgent | null
}

function cleanOptionalValue(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : null
}

export function getEnterpriseDefaultConfig(
  env: Readonly<Record<string, string | undefined>> | undefined = typeof process !== 'undefined'
    ? process.env
    : undefined
): EnterpriseDefaultConfig {
  return {
    gateway: {
      baseUrl: cleanOptionalValue(env?.ONETOX_GATEWAY_BASE_URL),
      defaultModel: cleanOptionalValue(env?.ONETOX_DEFAULT_MODEL),
      apiKeyEnvVar: cleanOptionalValue(env?.ONETOX_GATEWAY_API_KEY_ENV) ?? 'OPENAI_API_KEY'
    },
    gitea: {
      apiBaseUrl: cleanOptionalValue(env?.ONETOX_GITEA_API_BASE_URL)
    },
    lark: {
      // No public Feishu/Lark default: an enterprise deployment that has not configured its
      // intranet mirror must not silently reach the public cloud (endpoints fail closed).
      openApiBaseUrl: cleanOptionalValue(env?.ONETOX_LARK_OPEN_API_BASE_URL),
      accountsBaseUrl: cleanOptionalValue(env?.ONETOX_LARK_ACCOUNTS_BASE_URL),
      defaultAppId: cleanOptionalValue(env?.ONETOX_LARK_APP_ID)
    },
    pluginMarketplace: {
      internalGitUrl: cleanOptionalValue(env?.ONETOX_INTERNAL_PLUGIN_MARKETPLACE_URL),
      internalGitRef: cleanOptionalValue(env?.ONETOX_INTERNAL_PLUGIN_MARKETPLACE_REF) ?? 'main'
    },
    skills: {
      internalRepoUrl: cleanOptionalValue(env?.ONETOX_INTERNAL_SKILLS_REPO_URL)
    },
    mcpServers: {
      presetServers: []
    },
    defaultTuiAgent: 'opencode'
  }
}

export function resolveEnterpriseAgentDefaultEnv(
  config: EnterpriseDefaultConfig
): Partial<Record<TuiAgent, Record<string, string>>> {
  const entries: Record<string, string> = {}
  if (config.gateway.baseUrl) {
    entries.OPENAI_BASE_URL = config.gateway.baseUrl
    entries.OPENAI_API_BASE = config.gateway.baseUrl
  }
  if (config.gateway.defaultModel) {
    entries.ONETOX_DEFAULT_MODEL = config.gateway.defaultModel
  }
  if (Object.keys(entries).length === 0) {
    return {}
  }
  const result: Partial<Record<TuiAgent, Record<string, string>>> = {}
  for (const agent of ENTERPRISE_ALLOWED_TUI_AGENTS) {
    result[agent] = { ...entries }
  }
  return result
}
