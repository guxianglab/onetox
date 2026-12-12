import {
  AzureDevOpsIntegrationCard,
  GiteaIntegrationCard
} from '../../integrations/source-control/token-source-control-integration-cards'
import {
  GitHubIntegrationCard,
  GitLabIntegrationCard
} from '../../integrations/source-control/cli-source-control-integration-cards'
import { IntegrationCardPresentationProvider } from '../../integrations/presentation/integration-card-presentation'
import { useIntegrationProviderStatusRefresh } from '../../../runtime/hosts/observations/use-integration-provider-status-refresh'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { INTEGRATION_SETTING_TARGET_IDS } from './integrations-search'
import { useTranslate } from '@/i18n/use-translate'
import type { SettingsHostScope } from '../host-scope/settings-host-scope'
import { isEnterpriseFeatureEnabled } from '../../../../../shared/enterprise'

// Flat presentation turns each provider into one row: -mx-4 cancels its inset, and inner rules are dropped so only rows divide.
function ProviderRow({
  id,
  children
}: {
  /** Search anchor; task-provider cards carry their own. */
  id?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div id={id} data-settings-row="" className="scroll-mt-6 [&_.border-t]:border-t-0 [&>*]:-mx-4">
      {children}
    </div>
  )
}

export function IntegrationsPane({
  hostScope
}: {
  /** The host the Settings Host menu names; the cards that follow it read and change that host. */
  hostScope: SettingsHostScope
}): React.JSX.Element {
  const t = useTranslate()
  useIntegrationProviderStatusRefresh(hostScope)
  const showGithub = isEnterpriseFeatureEnabled('githubIntegration')
  const showGitlab = isEnterpriseFeatureEnabled('gitlabIntegration')
  const showAzureDevOps = isEnterpriseFeatureEnabled('azureDevOpsIntegration')
  const showGitea = isEnterpriseFeatureEnabled('giteaIntegration')

  return (
    <IntegrationCardPresentationProvider value="setup-guide">
      <div className="space-y-8">
        <SettingsGroup
          title={t('auto.components.settings.IntegrationsPane.298c65ecac', 'Review providers')}
          description={t(
            'auto.components.settings.IntegrationsPane.1683acbac4',
            'Connect the source hosts Orca can use for pull requests, merge requests, checks, and review status.'
          )}
        >
          {showGithub ? (
            <ProviderRow id={INTEGRATION_SETTING_TARGET_IDS.github}>
              <GitHubIntegrationCard />
            </ProviderRow>
          ) : null}
          {showGitlab ? (
            <ProviderRow id={INTEGRATION_SETTING_TARGET_IDS.gitlab}>
              <GitLabIntegrationCard />
            </ProviderRow>
          ) : null}
          {showAzureDevOps ? (
            <ProviderRow id={INTEGRATION_SETTING_TARGET_IDS.azuredevops}>
              <AzureDevOpsIntegrationCard />
            </ProviderRow>
          ) : null}
          {showGitea ? (
            <ProviderRow id={INTEGRATION_SETTING_TARGET_IDS.gitea}>
              <GiteaIntegrationCard />
            </ProviderRow>
          ) : null}
        </SettingsGroup>
      </div>
    </IntegrationCardPresentationProvider>
  )
}
