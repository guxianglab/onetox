import { defineMethod } from '../../core'
import { UsageCredentialApiKeyParams } from '../../../../../shared/rpc-contract/accounts/usage-credentials-params'
import {
  assertDeepSeekApiKeyOpensHere,
  clearDeepSeekApiKeyCredential,
  getDeepSeekCredentialsStatus,
  saveDeepSeekApiKeyCredential
} from '../../../../deepseek/deepseek-credential-commands'

// Host-local DeepSeek key management; replies expose presence/protection only.
// Never overwrite keys sealed by another OneTox app; forgetting them is allowed.
export const USAGE_CREDENTIAL_METHODS = [
  defineMethod({
    name: 'accounts.deepseekCredentialsStatus',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => getDeepSeekCredentialsStatus()
  }),
  defineMethod({
    name: 'accounts.deepseekSaveApiKey',
    permission: 'accounts-admin',
    share: 'not-shared',
    params: UsageCredentialApiKeyParams,
    handler: async ({ apiKey }) => {
      await assertDeepSeekApiKeyOpensHere()
      return saveDeepSeekApiKeyCredential(apiKey)
    }
  }),
  defineMethod({
    name: 'accounts.deepseekClearApiKey',
    permission: 'accounts-admin',
    share: 'not-shared',
    params: null,
    handler: async () => clearDeepSeekApiKeyCredential()
  })
] as const
