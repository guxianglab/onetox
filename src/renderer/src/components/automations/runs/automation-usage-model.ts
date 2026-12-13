import { getIntlLocale, translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { AutomationRunStatus } from '../../../../../shared/automations/history/automation-run'
import type { SetupTrustMismatch } from '../../../../../shared/worktree/create-types'

export type AutomationUsageSummary = {
  totalTokens: number
  estimatedCostUsd: number | null
  knownRuns: number
  unavailableRuns: number
  lastRunStatus?: AutomationRunStatus
  lastRunAt?: number
  lastRunListedAt?: number
  lastRunSetupSkipped?: boolean
  lastRunSetupSkippedContent?: SetupTrustMismatch
}

// Keep retained-run summaries shared across owning authorities; only display formatting belongs to the renderer.

export function formatAutomationTokens(
  value: number | null | undefined,
  intlLocale: string = getIntlLocale()
): string {
  if (!value) {
    return '0'
  }
  // Pick unit and precision after rounding, so 999,500 reads 1.0M and 9,950 reads 10k.
  if (Math.round(value / 1_000) >= 1_000) {
    return `${(value / 1_000_000).toFixed(Math.round(value / 100_000) >= 100 ? 0 : 1)}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(Math.round(value / 100) >= 100 ? 0 : 1)}k`
  }
  return value.toLocaleString(intlLocale)
}

export function formatAutomationCost(
  value: number | null | undefined,
  t: Translate = translate
): string {
  if (value === null || value === undefined) {
    return t('auto.components.automations.usage.costUnavailable', '—')
  }
  if (value > 0 && value < 0.01) {
    return `$${value.toFixed(4)}`
  }
  return `$${value.toFixed(2)}`
}

export function getAutomationUsageStatusLabel(
  _usage: null | undefined,
  t: Translate = translate
): string {
  return t('auto.components.automations.AutomationsPage.usageUnavailable', 'Usage unavailable')
}

export function formatAutomationUsageSummary(
  summary: AutomationUsageSummary | undefined,
  t: Translate = translate,
  intlLocale?: string
): string {
  if (!summary || summary.unavailableRuns > 0) {
    return summary?.knownRuns
      ? usageAmountText(summary, t, intlLocale)
      : t('auto.components.automations.AutomationsPage.usageUnavailable', 'Usage unavailable')
  }
  return summary.knownRuns > 0
    ? usageAmountText(summary, t, intlLocale)
    : t('auto.components.automations.AutomationsPage.noRunUsageYet', 'No run usage yet')
}

function usageAmountText(
  summary: AutomationUsageSummary,
  t: Translate = translate,
  intlLocale?: string
): string {
  return t(
    'auto.components.automations.AutomationsPage.runUsageSummaryTokens',
    '{{cost}} est. · {{tokens}} tokens',
    {
      count: summary.totalTokens,
      cost: formatAutomationCost(summary.estimatedCostUsd, t),
      tokens: formatAutomationTokens(summary.totalTokens, intlLocale),
      defaultValue_one: '{{cost}} est. · {{tokens}} token'
    }
  )
}
