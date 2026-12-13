import { describe, expect, it } from 'vitest'
import { larkEndpoints } from '../connector-bot-lark-contract'
import { createGlobalSettingsFixture } from '../settings/global-settings-test-fixture'
import {
  applyEnterpriseDefaultSettings,
  enforceEnterpriseSettingsPolicy,
  ENTERPRISE_ALLOWED_TASK_PROVIDERS,
  ENTERPRISE_ALLOWED_TUI_AGENTS,
  ENTERPRISE_FEATURE_FLAGS,
  getEnterpriseBrandConfig,
  getEnterpriseDefaultConfig,
  getEnterpriseDisabledTuiAgents,
  getEnterpriseFeatureFlags,
  isAgentAllowedByEnterprisePolicy,
  resolveEnterpriseEdition,
  UPSTREAM_FEATURE_FLAGS
} from './index'

describe('enterprise edition and feature flags', () => {
  it('honors explicit ONETOX_EDITION precedence and defaults Vitest workers to upstream', () => {
    expect(resolveEnterpriseEdition({ ONETOX_EDITION: 'enterprise', VITEST: 'true' })).toBe(
      'enterprise'
    )
    expect(resolveEnterpriseEdition({ ONETOX_EDITION: 'UPSTREAM', VITEST: 'false' })).toBe(
      'upstream'
    )
    expect(resolveEnterpriseEdition({ VITEST: 'true' })).toBe('upstream')
    expect(resolveEnterpriseEdition({})).toBe('enterprise')
  })

  it('disables monitoring, phone-home, remote platforms, and non-approved integrations in enterprise mode', () => {
    expect(ENTERPRISE_FEATURE_FLAGS).toEqual({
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
    expect(Object.values(UPSTREAM_FEATURE_FLAGS).every(Boolean)).toBe(true)
    expect(getEnterpriseFeatureFlags('upstream')).toBe(UPSTREAM_FEATURE_FLAGS)
    expect(getEnterpriseFeatureFlags('enterprise')).toBe(ENTERPRISE_FEATURE_FLAGS)
  })
})

describe('enterprise branding and agent allowlist', () => {
  it('applies safe brand overrides in enterprise mode while leaving upstream unchanged', () => {
    expect(getEnterpriseBrandConfig('upstream', { ONETOX_APP_NAME: 'Custom' })).toEqual({
      appName: 'Orca',
      devAppName: 'Orca Dev',
      appUserModelId: 'com.stablyai.orca',
      protocolScheme: 'orca',
      userDataDirName: 'orca',
      devUserDataDirName: 'orca-dev',
      workspaceRootFolderName: 'orca'
    })

    expect(
      getEnterpriseBrandConfig('enterprise', {
        ONETOX_APP_NAME: 'Acme ADE',
        ONETOX_APP_ID: 'com.acme.ade',
        ONETOX_PROTOCOL_SCHEME: 'ACME-ADE',
        ONETOX_USER_DATA_DIR_NAME: '../bad',
        ONETOX_WORKSPACE_DIR_NAME: 'acme-work'
      })
    ).toEqual({
      appName: 'Acme ADE',
      devAppName: 'Acme ADE Dev',
      appUserModelId: 'com.acme.ade',
      protocolScheme: 'acme-ade',
      userDataDirName: 'onetox',
      devUserDataDirName: 'onetox-dev',
      workspaceRootFolderName: 'acme-work'
    })
  })

  it('allows only opencode, opencode2, and dsh in enterprise mode', () => {
    expect(ENTERPRISE_ALLOWED_TUI_AGENTS).toEqual(['opencode', 'opencode2', 'dsh'])
    for (const agent of ENTERPRISE_ALLOWED_TUI_AGENTS) {
      expect(isAgentAllowedByEnterprisePolicy(agent, 'enterprise')).toBe(true)
    }

    const disabled = getEnterpriseDisabledTuiAgents('enterprise')
    expect(disabled).not.toContain('opencode')
    expect(disabled).not.toContain('opencode2')
    expect(disabled).not.toContain('dsh')
    expect(getEnterpriseDisabledTuiAgents('upstream')).toEqual([])
  })
})

describe('enterprise settings defaults and enforcement', () => {
  it('passes settings through unchanged in upstream mode', () => {
    const base = createGlobalSettingsFixture({
      defaultTuiAgent: 'opencode',
      defaultTaskSource: 'gitlab',
      visibleTaskProviders: ['gitlab']
    })
    expect(applyEnterpriseDefaultSettings(base, 'upstream')).toBe(base)
    expect(enforceEnterpriseSettingsPolicy(base, 'upstream')).toBe(base)
  })

  it('seeds enterprise defaults and enforces allowlists without clobbering user gateway env keys', () => {
    const env = {
      ONETOX_GATEWAY_BASE_URL: 'https://gw.internal.local/v1',
      ONETOX_DEFAULT_MODEL: 'deepseek-v3',
      ONETOX_GITEA_API_BASE_URL: 'https://gitea.internal.local'
    }
    const base = createGlobalSettingsFixture({
      defaultTuiAgent: 'opencode',
      defaultTaskSource: 'gitlab',
      visibleTaskProviders: ['gitlab'],
      showMobileButton: true,
      experimentalMobile: true,
      artifactSharingEnabled: true,
      agentSkillSharingEnabled: true,
      claudeOAuthUsageEnabled: true,
      claudeCodeThemeSync: true,
      agentDefaultEnv: {
        opencode: {
          OPENAI_BASE_URL: 'https://custom-user-override.local/v1',
          CUSTOM_FLAG: '1'
        }
      }
    })

    const defaulted = applyEnterpriseDefaultSettings(base, 'enterprise', env)
    expect(defaulted.defaultTuiAgent).toBe('opencode')
    expect(defaulted.defaultTaskSource).toBe('gitlab')
    expect(defaulted.visibleTaskProviders).toEqual([...ENTERPRISE_ALLOWED_TASK_PROVIDERS])
    expect(defaulted.giteaApiBaseUrl).toBe('https://gitea.internal.local')
    expect(defaulted.agentDefaultEnv?.opencode).toEqual({
      OPENAI_BASE_URL: 'https://custom-user-override.local/v1',
      OPENAI_API_BASE: 'https://gw.internal.local/v1',
      ONETOX_DEFAULT_MODEL: 'deepseek-v3',
      CUSTOM_FLAG: '1'
    })
    expect(defaulted.agentDefaultEnv?.dsh).toEqual({
      OPENAI_BASE_URL: 'https://gw.internal.local/v1',
      OPENAI_API_BASE: 'https://gw.internal.local/v1',
      ONETOX_DEFAULT_MODEL: 'deepseek-v3'
    })

    const enforced = enforceEnterpriseSettingsPolicy(base, 'enterprise', env)
    expect(enforced.defaultTuiAgent).toBe('opencode')
    expect(enforced.disabledTuiAgents).not.toContain('opencode')
    expect(enforced.visibleTaskProviders).toEqual(['gitlab'])
    expect(enforced.defaultTaskSource).toBe('gitlab')
    expect(enforced.giteaApiBaseUrl).toBe('https://gitea.internal.local')
    expect(enforced.showMobileButton).toBe(false)
    expect(enforced.experimentalMobile).toBe(false)
    expect(enforced.artifactSharingEnabled).toBe(false)
    expect(enforced.agentSkillSharingEnabled).toBe(false)
    expect(enforced.claudeOAuthUsageEnabled).toBe(false)
    expect(enforced.claudeCodeThemeSync).toBe(false)
    expect(enforced.agentDefaultEnv?.opencode?.OPENAI_BASE_URL).toBe(
      'https://custom-user-override.local/v1'
    )

    const defaults = getEnterpriseDefaultConfig(env)
    // No public fallback: unconfigured lark endpoints stay unset so requests fail closed.
    expect(defaults.lark.openApiBaseUrl).toBeNull()
    expect(defaults.lark.accountsBaseUrl).toBeNull()
  })
})

describe('larkEndpoints enterprise integration', () => {
  it('uses enterprise Feishu URLs only in enterprise mode while keeping upstream and lark intact', () => {
    expect(larkEndpoints('feishu').openApiBaseUrl).toBe('https://open.feishu.cn')

    const prevEdition = process.env.ONETOX_EDITION
    const prevOpenApi = process.env.ONETOX_LARK_OPEN_API_BASE_URL
    const prevAccounts = process.env.ONETOX_LARK_ACCOUNTS_BASE_URL
    try {
      process.env.ONETOX_EDITION = 'enterprise'
      process.env.ONETOX_LARK_OPEN_API_BASE_URL = 'https://open.feishu.internal/'
      process.env.ONETOX_LARK_ACCOUNTS_BASE_URL = 'https://accounts.feishu.internal/'

      expect(larkEndpoints('feishu')).toEqual({
        region: 'feishu',
        openApiBaseUrl: 'https://open.feishu.internal',
        accountsBaseUrl: 'https://accounts.feishu.internal',
        consoleUrl: 'https://open.feishu.internal/app',
        adminConsoleUrl: 'https://feishu.cn/admin'
      })
      // Enterprise lark region follows the same configured mirror, never the public domain.
      expect(larkEndpoints('lark')).toEqual({
        region: 'lark',
        openApiBaseUrl: 'https://open.feishu.internal',
        accountsBaseUrl: 'https://accounts.feishu.internal',
        consoleUrl: 'https://open.feishu.internal/app',
        adminConsoleUrl: 'https://www.larksuite.com/admin'
      })
    } finally {
      if (prevEdition === undefined) {
        delete process.env.ONETOX_EDITION
      } else {
        process.env.ONETOX_EDITION = prevEdition
      }
      if (prevOpenApi === undefined) {
        delete process.env.ONETOX_LARK_OPEN_API_BASE_URL
      } else {
        process.env.ONETOX_LARK_OPEN_API_BASE_URL = prevOpenApi
      }
      if (prevAccounts === undefined) {
        delete process.env.ONETOX_LARK_ACCOUNTS_BASE_URL
      } else {
        process.env.ONETOX_LARK_ACCOUNTS_BASE_URL = prevAccounts
      }
    }
  })

  it('fails closed on the reserved invalid host when no intranet mirror is configured', () => {
    const prevEdition = process.env.ONETOX_EDITION
    const prevOpenApi = process.env.ONETOX_LARK_OPEN_API_BASE_URL
    const prevAccounts = process.env.ONETOX_LARK_ACCOUNTS_BASE_URL
    try {
      process.env.ONETOX_EDITION = 'enterprise'
      delete process.env.ONETOX_LARK_OPEN_API_BASE_URL
      delete process.env.ONETOX_LARK_ACCOUNTS_BASE_URL

      for (const region of ['feishu', 'lark'] as const) {
        const endpoints = larkEndpoints(region)
        expect(endpoints.openApiBaseUrl).toBe('https://open.feishu.invalid')
        expect(endpoints.accountsBaseUrl).toBe('https://open.feishu.invalid')
        expect(endpoints.consoleUrl).toBe('https://open.feishu.invalid/app')
      }
    } finally {
      if (prevEdition === undefined) {
        delete process.env.ONETOX_EDITION
      } else {
        process.env.ONETOX_EDITION = prevEdition
      }
      if (prevOpenApi === undefined) {
        delete process.env.ONETOX_LARK_OPEN_API_BASE_URL
      } else {
        process.env.ONETOX_LARK_OPEN_API_BASE_URL = prevOpenApi
      }
      if (prevAccounts === undefined) {
        delete process.env.ONETOX_LARK_ACCOUNTS_BASE_URL
      } else {
        process.env.ONETOX_LARK_ACCOUNTS_BASE_URL = prevAccounts
      }
    }
  })
})
