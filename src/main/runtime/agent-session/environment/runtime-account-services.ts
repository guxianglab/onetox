import type {
  ClaudeRateLimitAccountsState,
  CodexRateLimitAccountsState,
  ManagedDataAccountsState
} from '../../../../shared/agent-accounts/managed-account-types'
import type { RateLimitState } from '../../../../shared/agent-usage/rate-limits/rate-limit-types'

export type RuntimeAccountServices = Record<string, never>

export type AccountsSnapshot = {
  opencode?: ManagedDataAccountsState
  claude?: ClaudeRateLimitAccountsState
  codex?: CodexRateLimitAccountsState
  rateLimits?: RateLimitState
}
