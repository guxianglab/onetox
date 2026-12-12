/** Share host-local DeepSeek key ownership across IPC/RPC so paired clients save where usage polling runs; remain Electron-free. */
import {
  clearDeepSeekApiKey,
  deepSeekApiKeyEnvelopeFile,
  getDeepSeekApiKeyProtection,
  hasDeepSeekEnvApiKey,
  hasSavedDeepSeekApiKey,
  saveDeepSeekApiKey
} from './deepseek-api-key-store'
import {
  refuseCredentialSealedElsewhere,
  savedCredentialUnreadable
} from '../credentials/saved-credential-readability'
import type { DeepSeekCredentialsStatus } from '../../shared/agent-accounts/usage-credentials/deepseek-credentials-status'

/** Callers still hand a usage refresher in; usage polling is gone, so the param is unused. */
type UsageRefresher = object

export async function getDeepSeekCredentialsStatus(): Promise<DeepSeekCredentialsStatus> {
  const apiKeyConfigured = await hasSavedDeepSeekApiKey()
  return {
    apiKeyConfigured,
    envKeyConfigured: hasDeepSeekEnvApiKey(),
    apiKeyProtection: await getDeepSeekApiKeyProtection(),
    apiKeyUnreadable: apiKeyConfigured ? await apiKeyUnreadable() : undefined
  }
}

async function apiKeyUnreadable(): Promise<ReturnType<typeof savedCredentialUnreadable>> {
  return savedCredentialUnreadable(deepSeekApiKeyEnvelopeFile())
}

/** Reject save when this host cannot open the existing seal; forgetting remains allowed. */
export async function assertDeepSeekApiKeyOpensHere(): Promise<void> {
  if ((await apiKeyUnreadable()) === 'sealed-elsewhere') {
    refuseCredentialSealedElsewhere('DeepSeek API key')
  }
}

function refreshAfterChange(_rateLimits: UsageRefresher | null, _action: 'save' | 'clear'): void {
  // Usage polling is gone; DeepSeek keys are plain storage now.
}

export async function saveDeepSeekApiKeyCredential(
  rateLimits: UsageRefresher | null,
  key: unknown
): Promise<DeepSeekCredentialsStatus> {
  if (typeof key !== 'string') {
    throw new Error('DeepSeek API key must be a string')
  }
  await assertDeepSeekApiKeyOpensHere()
  await saveDeepSeekApiKey(key)
  refreshAfterChange(rateLimits, 'save')
  return getDeepSeekCredentialsStatus()
}

export async function clearDeepSeekApiKeyCredential(
  rateLimits: UsageRefresher | null
): Promise<DeepSeekCredentialsStatus> {
  await clearDeepSeekApiKey()
  refreshAfterChange(rateLimits, 'clear')
  return getDeepSeekCredentialsStatus()
}
