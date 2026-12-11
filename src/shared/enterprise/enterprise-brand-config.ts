import { resolveEnterpriseEdition, type EnterpriseEdition } from './enterprise-edition'

export type EnterpriseBrandConfig = {
  appName: string
  devAppName: string
  appUserModelId: string
  protocolScheme: string
  userDataDirName: string
  devUserDataDirName: string
  workspaceRootFolderName: string
}

export const UPSTREAM_BRAND_CONFIG: Readonly<EnterpriseBrandConfig> = Object.freeze({
  appName: 'Orca',
  devAppName: 'Orca Dev',
  appUserModelId: 'com.stablyai.orca',
  protocolScheme: 'orca',
  userDataDirName: 'orca',
  devUserDataDirName: 'orca-dev',
  workspaceRootFolderName: 'orca'
})

export const ENTERPRISE_BRAND_CONFIG: Readonly<EnterpriseBrandConfig> = Object.freeze({
  appName: 'OneTox',
  devAppName: 'OneTox Dev',
  appUserModelId: 'com.guxianglab.onetox',
  protocolScheme: 'onetox',
  userDataDirName: 'onetox',
  devUserDataDirName: 'onetox-dev',
  workspaceRootFolderName: 'onetox'
})

function cleanNonEmpty(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : null
}

function cleanFolderName(value: string | undefined): string | null {
  const trimmed = cleanNonEmpty(value)
  if (!trimmed || trimmed === '.' || trimmed === '..' || /[\\/]/.test(trimmed)) {
    return null
  }
  return trimmed
}

function cleanProtocolScheme(value: string | undefined): string | null {
  const trimmed = cleanNonEmpty(value)?.toLowerCase()
  if (!trimmed || !/^[a-z][a-z0-9+.-]*$/.test(trimmed)) {
    return null
  }
  return trimmed
}

export function getEnterpriseBrandConfig(
  edition: EnterpriseEdition = resolveEnterpriseEdition(),
  env: Readonly<Record<string, string | undefined>> | undefined = typeof process !== 'undefined'
    ? process.env
    : undefined
): EnterpriseBrandConfig {
  if (edition !== 'enterprise') {
    return { ...UPSTREAM_BRAND_CONFIG }
  }
  const appName = cleanNonEmpty(env?.ONETOX_APP_NAME) ?? ENTERPRISE_BRAND_CONFIG.appName
  const userDataDirName =
    cleanFolderName(env?.ONETOX_USER_DATA_DIR_NAME) ?? ENTERPRISE_BRAND_CONFIG.userDataDirName
  return {
    appName,
    devAppName: `${appName} Dev`,
    appUserModelId: cleanNonEmpty(env?.ONETOX_APP_ID) ?? ENTERPRISE_BRAND_CONFIG.appUserModelId,
    protocolScheme:
      cleanProtocolScheme(env?.ONETOX_PROTOCOL_SCHEME) ?? ENTERPRISE_BRAND_CONFIG.protocolScheme,
    userDataDirName,
    devUserDataDirName: `${userDataDirName}-dev`,
    workspaceRootFolderName:
      cleanFolderName(env?.ONETOX_WORKSPACE_DIR_NAME) ??
      ENTERPRISE_BRAND_CONFIG.workspaceRootFolderName
  }
}
