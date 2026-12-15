import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isEnterpriseEdition } from '../../shared/enterprise/enterprise-edition'

const ENTERPRISE_CONFIG_ENV_VAR = 'ONETOX_ENTERPRISE_CONFIG'
const PACKAGED_ENTERPRISE_CONFIG_FILE = 'enterprise-config.json'

const CONFIG_FIELD_TO_ENV = [
  ['appName', 'ONETOX_APP_NAME'],
  ['appId', 'ONETOX_APP_ID'],
  ['protocolScheme', 'ONETOX_PROTOCOL_SCHEME'],
  ['userDataDirName', 'ONETOX_USER_DATA_DIR_NAME'],
  ['workspaceDirName', 'ONETOX_WORKSPACE_DIR_NAME'],
  ['gatewayBaseUrl', 'ONETOX_GATEWAY_BASE_URL'],
  ['defaultModel', 'ONETOX_DEFAULT_MODEL'],
  ['gatewayApiKeyEnv', 'ONETOX_GATEWAY_API_KEY_ENV'],
  ['giteaApiBaseUrl', 'ONETOX_GITEA_API_BASE_URL'],
  ['larkOpenApiBaseUrl', 'ONETOX_LARK_OPEN_API_BASE_URL'],
  ['larkAccountsBaseUrl', 'ONETOX_LARK_ACCOUNTS_BASE_URL'],
  ['larkAppId', 'ONETOX_LARK_APP_ID'],
  ['internalPluginMarketplaceUrl', 'ONETOX_INTERNAL_PLUGIN_MARKETPLACE_URL'],
  ['internalPluginMarketplaceRef', 'ONETOX_INTERNAL_PLUGIN_MARKETPLACE_REF'],
  ['internalSkillsRepoUrl', 'ONETOX_INTERNAL_SKILLS_REPO_URL'],
  ['updateFeedUrl', 'ONETOX_UPDATE_FEED_URL']
] as const

function resolveConfigFilePath(options: {
  configPath?: string
  resourcesPath?: string
  isPackaged?: boolean
  env: NodeJS.ProcessEnv
}): string | null {
  const explicit = options.configPath?.trim() || options.env[ENTERPRISE_CONFIG_ENV_VAR]?.trim()
  if (explicit) {
    return explicit
  }
  if (options.isPackaged && options.resourcesPath) {
    return join(options.resourcesPath, PACKAGED_ENTERPRISE_CONFIG_FILE)
  }
  return null
}

function isMissingFileError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'ENOENT' || error.code === 'ENOTDIR')
  )
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function loadEnterpriseRuntimeOverrides(
  options: {
    configPath?: string
    resourcesPath?: string
    isPackaged?: boolean
    env?: NodeJS.ProcessEnv
  } = {}
): Promise<boolean> {
  const env = options.env ?? process.env
  if (!isEnterpriseEdition(env)) {
    return false
  }
  const filePath = resolveConfigFilePath({
    configPath: options.configPath,
    resourcesPath: options.resourcesPath,
    isPackaged: options.isPackaged,
    env
  })
  if (!filePath) {
    return false
  }
  let raw: string
  try {
    raw = await readFile(filePath, 'utf8')
  } catch (error) {
    if (!isMissingFileError(error)) {
      console.warn('[enterprise] Failed to read enterprise-config.json:', error)
    }
    return false
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    console.warn('[enterprise] Malformed enterprise-config.json; ignoring overrides:', error)
    return false
  }
  if (!isPlainRecord(parsed)) {
    console.warn('[enterprise] enterprise-config.json must be a JSON object; ignoring overrides')
    return false
  }
  let applied = false
  for (const [field, envVar] of CONFIG_FIELD_TO_ENV) {
    const existing = env[envVar]?.trim()
    if (existing) {
      continue
    }
    const value = parsed[field]
    if (typeof value === 'string' && value.trim().length > 0) {
      env[envVar] = value.trim()
      applied = true
    }
  }
  return applied
}
