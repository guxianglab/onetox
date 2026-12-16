import { useState } from 'react'
import { Trans } from 'react-i18next'
import { GiteaIntegrationCard } from '@/components/integrations/source-control/token-source-control-integration-cards'
import { GitLabIntegrationCard } from '@/components/integrations/source-control/cli-source-control-integration-cards'
import {
  IntegrationCardGroup,
  IntegrationCardPresentationProvider
} from '@/components/integrations/presentation/integration-card-presentation'
import { useIntegrationProviderStatusRefresh } from '@/runtime/hosts/observations/use-integration-provider-status-refresh'
import { IntegrationStep } from './connect-integration-step'
import {
  deriveIntegrationFlowState,
  useIntegrationConnectionStatus
} from './use-integration-connection-status'
import { i18n } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'

// Recommend review before tasks without gating either; completion follows real provider status.
export function ConnectIntegrationsList(): React.JSX.Element {
  const t = useTranslate()
  useIntegrationProviderStatusRefresh()
  const status = useIntegrationConnectionStatus()
  const [reviewReopened, setReviewReopened] = useState(false)

  const flow = deriveIntegrationFlowState({
    reviewConnected: status.reviewConnected,
    codeHostTaskProviderName: status.codeHostTaskProviderName
  })
  const reviewDone = status.reviewConnected
  const reviewExpanded = !reviewDone || reviewReopened
  const reviewCanToggle = reviewDone
  // Reset manual expansion when connection facts change so stale choices cannot override the new defaults.
  const [taskToggle, setTaskToggle] = useState<{
    expanded: boolean
    whenReviewDone: boolean
  } | null>(null)
  const taskToggleCurrent = taskToggle !== null && taskToggle.whenReviewDone === reviewDone
  const taskExpanded = taskToggleCurrent ? taskToggle.expanded : reviewDone

  return (
    <IntegrationCardPresentationProvider value="setup-guide">
      <div className="space-y-2.5">
        <IntegrationStep
          index={0}
          state={flow.review}
          expanded={reviewExpanded}
          title={t(
            'auto.components.feature.wall.ConnectIntegrationsList.review_step_title',
            'See PR status while agents work'
          )}
          description={t(
            'auto.components.feature.wall.ConnectIntegrationsList.review_step_description',
            'Connect a review provider so OneTox can show PR or MR status, checks, and reviews.'
          )}
          summary={
            <Trans
              i18n={i18n}
              defaults={t(
                'auto.components.feature.wall.ConnectIntegrationsList.reviewConnectedSummary',
                '<provider>{{provider}}</provider> connected for review status',
                { provider: status.reviewProviderName }
              )}
              components={{ provider: <span className="font-semibold text-foreground" /> }}
            />
          }
          onToggle={() => setReviewReopened((value) => !value)}
          canToggle={reviewCanToggle}
        >
          <IntegrationCardGroup>
            <GitLabIntegrationCard />
            <GiteaIntegrationCard />
          </IntegrationCardGroup>
        </IntegrationStep>

        <IntegrationStep
          index={1}
          state={flow.task}
          expanded={taskExpanded}
          title={t(
            'auto.components.feature.wall.ConnectIntegrationsList.task_step_title',
            'Start agents on your tasks without leaving OneTox'
          )}
          description={t(
            'auto.components.feature.wall.ConnectIntegrationsList.33b650af52',
            'Connect where your team tracks work. OneTox starts workspaces with the issue title, link, and context already attached.'
          )}
          summary={
            <Trans
              i18n={i18n}
              defaults={t(
                'auto.components.feature.wall.ConnectIntegrationsList.codeHostTasksSummary',
                '<provider>{{provider}}</provider> issues available as tasks',
                { provider: status.codeHostTaskProviderName }
              )}
              components={{ provider: <span className="font-semibold text-foreground" /> }}
            />
          }
          onToggle={() =>
            setTaskToggle({
              expanded: !taskExpanded,
              whenReviewDone: reviewDone
            })
          }
        >
          <p className="px-1 pt-0.5 text-[12px] leading-snug text-muted-foreground">
            {t(
              'auto.components.feature.wall.ConnectIntegrationsList.code_host_tasks_caption',
              "Your code host's issues also work as tasks."
            )}
          </p>
          <IntegrationCardGroup>
            <GitLabIntegrationCard />
          </IntegrationCardGroup>
        </IntegrationStep>
      </div>
    </IntegrationCardPresentationProvider>
  )
}
