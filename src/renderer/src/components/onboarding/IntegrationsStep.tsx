import { useTranslate } from '@/i18n/use-translate'

const CAPABILITIES = [
  {
    key: 'components.onboarding.integrations.capabilities.startWorkspaceFromIssue',
    fallback:
      'Start a workspace from any issue or pull request, prefilled with its title and context'
  },
  {
    key: 'components.onboarding.integrations.capabilities.browseIssues',
    fallback: 'Browse issues and pull requests in the Tasks view without leaving OneTox'
  },
  {
    key: 'components.onboarding.integrations.capabilities.reviewStatus',
    fallback: 'See issue state, review status, and CI checks on every worktree'
  },
  {
    key: 'components.onboarding.integrations.capabilities.managePullRequests',
    fallback: 'Read, comment on, and merge pull requests without leaving OneTox'
  }
] as const

export function IntegrationsStep(): React.JSX.Element {
  const t = useTranslate()

  return (
    <div className="space-y-6">
      <ul className="-mt-6 space-y-1.5 text-[14px] leading-relaxed text-muted-foreground">
        {CAPABILITIES.map(({ key, fallback }) => (
          <li key={key} className="flex gap-2.5">
            <span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
            <span>{t(key, fallback)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 rounded-xl border border-border bg-muted/10 px-5 py-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[14px] font-medium text-foreground/70">
            {t('auto.components.onboarding.IntegrationsStep.3a3e360289', 'More task sources')}
          </span>
          <span className="text-[13px] leading-relaxed text-muted-foreground">
            {t(
              'auto.components.onboarding.IntegrationsStep.277f30eb34',
              'GitLab and Gitea live in Settings > Integrations.'
            )}
          </span>
        </div>
      </div>
    </div>
  )
}
