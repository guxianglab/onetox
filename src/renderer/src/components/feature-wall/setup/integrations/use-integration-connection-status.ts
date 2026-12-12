import { useAppStore } from '@/store/index'
import { getLocalPreflightContext } from '@/runtime/hosts/preflight/local-preflight-context'
import { localPreflightContextKey } from '../../../../runtime/hosts/preflight/local-preflight-context-key'

export type IntegrationStepState = 'active' | 'done' | 'upcoming'

// GitLab issues satisfy the task step without a dedicated tracker.
export function deriveIntegrationStepStates(input: {
  reviewConnected: boolean
  codeHostTaskConnected: boolean
}): { review: IntegrationStepState; task: IntegrationStepState; complete: boolean } {
  const review: IntegrationStepState = input.reviewConnected ? 'done' : 'active'
  const taskResolved = input.codeHostTaskConnected
  const task: IntegrationStepState = taskResolved
    ? 'done'
    : input.reviewConnected
      ? 'active'
      : 'upcoming'
  return { review, task, complete: input.reviewConnected && taskResolved }
}

export function deriveIntegrationFlowState(input: {
  reviewConnected: boolean
  codeHostTaskProviderName: 'GitLab' | null
}): {
  review: IntegrationStepState
  task: IntegrationStepState
  complete: boolean
  taskResolved: boolean
} {
  const stepStates = deriveIntegrationStepStates({
    reviewConnected: input.reviewConnected,
    codeHostTaskConnected: input.codeHostTaskProviderName !== null
  })
  return {
    ...stepStates,
    taskResolved: stepStates.task === 'done'
  }
}

type CliStatus = {
  installed?: boolean
  authenticated?: boolean
}

type TokenReviewStatus = {
  configured?: boolean
  authenticated?: boolean
  baseUrl?: string | null
  tokenConfigured?: boolean
}

type ProviderStatusFacts = {
  preflightStatus: {
    glab?: CliStatus
    gitea?: TokenReviewStatus
  } | null
  preflightStatusChecked: boolean
  preflightStatusContextKey: string | null
  preflightStatusError: string | null
  preflightStatusLoading: boolean
  expectedPreflightContextKey: string
  /**
   * Carried by callers from before the Linear/Jira trackers and their runtime-context keys were
   * removed; no longer read, kept optional so existing call sites keep typechecking.
   */
  providerRuntimeContextKey?: string
  linearStatus?: { connected?: boolean }
  linearStatusChecked?: boolean
  linearStatusContextKey?: string | null
  jiraStatus?: { connected?: boolean }
  jiraStatusChecked?: boolean
  jiraStatusContextKey?: string | null
}

export type IntegrationConnectionStatus = {
  reviewConnected: boolean
  reviewProviderName: 'GitLab' | 'Gitea' | null
  // GitLab issues can double as tasks.
  codeHostTaskProviderName: 'GitLab' | null
  // Any usable task source satisfies this legacy-named field.
  trackerConnected: boolean
  // True while the code-host check is unresolved, stale or loading.
  checking: boolean
}

function isGiteaReviewConfigured(status: TokenReviewStatus | undefined): boolean {
  if (status?.configured !== true) {
    return false
  }
  if (status.tokenConfigured === true && status.authenticated !== true) {
    return false
  }
  return true
}

export function deriveIntegrationConnectionStatus(
  facts: ProviderStatusFacts
): IntegrationConnectionStatus {
  const preflightCurrent = facts.preflightStatusContextKey === facts.expectedPreflightContextKey
  const reviewChecking =
    facts.preflightStatusLoading || !facts.preflightStatusChecked || !preflightCurrent
  const reviewReadyForConnection = !reviewChecking && facts.preflightStatusError === null
  const gitlabConnected =
    reviewReadyForConnection &&
    facts.preflightStatus?.glab?.installed === true &&
    facts.preflightStatus.glab.authenticated === true
  const giteaConnected =
    reviewReadyForConnection && isGiteaReviewConfigured(facts.preflightStatus?.gitea)
  const codeHostTaskProviderName = gitlabConnected ? 'GitLab' : null

  return {
    reviewConnected: gitlabConnected || giteaConnected,
    reviewProviderName: gitlabConnected ? 'GitLab' : giteaConnected ? 'Gitea' : null,
    codeHostTaskProviderName,
    trackerConnected: codeHostTaskProviderName !== null,
    checking: codeHostTaskProviderName === null && reviewChecking
  }
}

export function useIntegrationConnectionStatus(): IntegrationConnectionStatus {
  const preflightStatus = useAppStore((s) => s.preflightStatus)
  const preflightStatusChecked = useAppStore((s) => s.preflightStatusChecked)
  const preflightStatusContextKey = useAppStore((s) => s.preflightStatusContextKey)
  const preflightStatusError = useAppStore((s) => s.preflightStatusError)
  const preflightStatusLoading = useAppStore((s) => s.preflightStatusLoading)
  const expectedPreflightContextKey = useAppStore((s) =>
    localPreflightContextKey(getLocalPreflightContext(s))
  )

  return deriveIntegrationConnectionStatus({
    preflightStatus,
    preflightStatusChecked,
    preflightStatusContextKey,
    preflightStatusError,
    preflightStatusLoading,
    expectedPreflightContextKey
  })
}
