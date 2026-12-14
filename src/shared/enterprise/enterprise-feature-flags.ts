import { resolveEnterpriseEdition, type EnterpriseEdition } from './enterprise-edition'

export type EnterpriseFeatureFlags = {
  telemetry: boolean
  observabilityTracing: boolean
  crashReporting: boolean
  hangWatchdog: boolean
  perfNotices: boolean
  statsAndUsage: boolean
  starNag: boolean
  autoUpdater: boolean
  upstreamCloud: boolean
  browserPasswordImport: boolean
  aiVault: boolean
  wslHosts: boolean
  sshAndRemoteHosts: boolean
  mobileClient: boolean
  githubIntegration: boolean
  gitlabIntegration: boolean
  bitbucketIntegration: boolean
  azureDevOpsIntegration: boolean
  giteaIntegration: boolean
  jiraIntegration: boolean
  linearIntegration: boolean
  googleIntegration: boolean
  telegramIntegration: boolean
  slackIntegration: boolean
  discordIntegration: boolean
  composioIntegration: boolean
  larkIntegration: boolean
  webhooksAndBots: boolean
  automations: boolean
  mcpServers: boolean
  skills: boolean
  memoryAndNotebook: boolean
  plugins: boolean
  embeddedBrowser: boolean
  computerUse: boolean
  voiceDictation: boolean
  emulator: boolean
  upstreamPluginMarketplaces: boolean
}

export type EnterpriseFeatureFlagKey = keyof EnterpriseFeatureFlags

export const UPSTREAM_FEATURE_FLAGS: Readonly<EnterpriseFeatureFlags> = Object.freeze({
  telemetry: true,
  observabilityTracing: true,
  crashReporting: true,
  hangWatchdog: true,
  perfNotices: true,
  statsAndUsage: true,
  starNag: true,
  autoUpdater: true,
  upstreamCloud: true,
  browserPasswordImport: true,
  aiVault: true,
  wslHosts: true,
  sshAndRemoteHosts: true,
  mobileClient: true,
  githubIntegration: true,
  gitlabIntegration: true,
  bitbucketIntegration: true,
  azureDevOpsIntegration: true,
  giteaIntegration: true,
  jiraIntegration: true,
  linearIntegration: true,
  googleIntegration: true,
  telegramIntegration: true,
  slackIntegration: true,
  discordIntegration: true,
  composioIntegration: true,
  larkIntegration: true,
  webhooksAndBots: true,
  automations: true,
  mcpServers: true,
  skills: true,
  memoryAndNotebook: true,
  plugins: true,
  embeddedBrowser: true,
  computerUse: true,
  voiceDictation: true,
  emulator: true,
  upstreamPluginMarketplaces: true
})

export const ENTERPRISE_FEATURE_FLAGS: Readonly<EnterpriseFeatureFlags> = Object.freeze({
  telemetry: false,
  observabilityTracing: false,
  crashReporting: false,
  hangWatchdog: false,
  perfNotices: false,
  statsAndUsage: false,
  starNag: false,
  autoUpdater: false,
  upstreamCloud: false,
  browserPasswordImport: false,
  aiVault: false,
  wslHosts: false,
  sshAndRemoteHosts: false,
  mobileClient: false,
  githubIntegration: false,
  gitlabIntegration: true,
  bitbucketIntegration: false,
  azureDevOpsIntegration: false,
  giteaIntegration: true,
  jiraIntegration: false,
  linearIntegration: false,
  googleIntegration: false,
  telegramIntegration: false,
  slackIntegration: false,
  discordIntegration: false,
  composioIntegration: false,
  larkIntegration: true,
  webhooksAndBots: true,
  automations: true,
  mcpServers: true,
  skills: true,
  memoryAndNotebook: true,
  plugins: true,
  embeddedBrowser: true,
  computerUse: true,
  voiceDictation: false,
  emulator: false,
  upstreamPluginMarketplaces: false
})

export function getEnterpriseFeatureFlags(
  edition: EnterpriseEdition = resolveEnterpriseEdition()
): Readonly<EnterpriseFeatureFlags> {
  return edition === 'enterprise' ? ENTERPRISE_FEATURE_FLAGS : UPSTREAM_FEATURE_FLAGS
}

export function isEnterpriseFeatureEnabled(
  flag: EnterpriseFeatureFlagKey,
  edition: EnterpriseEdition = resolveEnterpriseEdition()
): boolean {
  return getEnterpriseFeatureFlags(edition)[flag]
}

export function isEnterpriseSettingsSectionEnabled(
  sectionId: string,
  flags: Readonly<EnterpriseFeatureFlags> = getEnterpriseFeatureFlags()
): boolean {
  switch (sectionId) {
    case 'ssh':
    case 'servers':
      return flags.sshAndRemoteHosts
    case 'privacy':
      return flags.telemetry
    case 'stats':
      return flags.statsAndUsage
    case 'mobile':
      return flags.mobileClient
    case 'voice':
      return flags.voiceDictation
    case 'mobile-emulator':
      return flags.emulator
    case 'orca-account':
    case 'artifacts':
    case 'share-skills':
    case 'shared-links':
      return flags.upstreamCloud
    case 'linear':
      return flags.linearIntegration
    case 'session-history':
      return flags.aiVault
    default:
      return true
  }
}
