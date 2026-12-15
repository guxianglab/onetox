/** Share host-local DeepSeek key management across IPC/RPC; remain Electron-free. */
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

export async function saveDeepSeekApiKeyCredential(
  key: unknown
): Promise<DeepSeekCredentialsStatus> {
  if (typeof key !== 'string') {
    throw new Error('DeepSeek API key must be a string')
  }
  await assertDeepSeekApiKeyOpensHere()
  await saveDeepSeekApiKey(key)
  return getDeepSeekCredentialsStatus()
}

export async function clearDeepSeekApiKeyCredential(): Promise<DeepSeekCredentialsStatus> {
  await clearDeepSeekApiKey()
  return getDeepSeekCredentialsStatus()
}
