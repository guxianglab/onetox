import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import {
  resolveSupportedHostedReviewCopyProvider,
  type LocalizedHostedReviewCopy,
  type SupportedHostedReviewCopyProvider
} from '@/i18n/hosted-review-localized-copy'

// Commands and variable names stay untranslated.
const SIGN_IN_COMMANDS = { gitlab: 'glab auth login' } as const

export function authRequiredDetail(
  provider: SupportedHostedReviewCopyProvider,
  copy: LocalizedHostedReviewCopy,
  t: Translate = translate
): string {
  if (provider === 'gitlab') {
    return t(
      'sourceControl.createReviewFailure.authRequiredCommand',
      '{{providerName}} is not authenticated. Next step: run {{command}} in this environment.',
      { providerName: copy.providerName, command: SIGN_IN_COMMANDS[provider] }
    )
  }
  // Token alone no longer authenticates: the token is only sent to the configured server origin.
  return t(
    'sourceControl.createReviewFailure.authRequiredGitea',
    'Gitea is not authenticated. Next step: set ORCA_GITEA_TOKEN and your Gitea server URL in Settings > Integrations (or ORCA_GITEA_API_BASE_URL) in this environment.'
  )
}

/** Short sign-in step for space-constrained surfaces like the Create PR dropdown hint. */
export function hostedReviewSignInHint(
  provider: HostedReviewProvider | undefined,
  t: Translate = translate
): string {
  const supported = resolveSupportedHostedReviewCopyProvider(provider)
  if (supported === 'gitlab') {
    return t(
      'sourceControl.createReviewFailure.signInHintCommand',
      'Run {{command}} in this environment',
      { command: SIGN_IN_COMMANDS[supported] }
    )
  }
  return t(
    'sourceControl.createReviewFailure.signInHintGitea',
    'Set ORCA_GITEA_TOKEN and your Gitea server URL in Settings > Integrations'
  )
}
