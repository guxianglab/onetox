import type { DeepSeekCredentialsStatus } from '../../../shared/agent-accounts/usage-credentials/deepseek-credentials-status'

export type DeepSeekCredentialsApi = {
  // Report presence of the saved key and DEEPSEEK_API_KEY env fallback without exposing either value.
  getStatus: () => Promise<DeepSeekCredentialsStatus>
  saveApiKey: (key: string) => Promise<DeepSeekCredentialsStatus>
  clearApiKey: () => Promise<DeepSeekCredentialsStatus>
}
