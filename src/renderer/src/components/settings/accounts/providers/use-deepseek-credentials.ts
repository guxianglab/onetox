import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type { DeepSeekCredentialsStatus } from '../../../../../../shared/agent-accounts/usage-credentials/deepseek-credentials-status'

const HOST_ONLY_KEY_ERROR =
  'DeepSeek API keys can only be changed in the desktop app on the computer running OneTox.'

type CredentialOutcome =
  | { ok: true; status: DeepSeekCredentialsStatus }
  | { ok: false; error: unknown }

/** Module-level so React Compiler never sees control flow it cannot lower. */
async function applyCredentialUpdate(
  api: typeof window.api.deepseekCredentials,
  action: 'save' | 'clear',
  apiKeyDraft: string
): Promise<CredentialOutcome> {
  try {
    const next =
      action === 'save' ? await api.saveApiKey(apiKeyDraft.trim()) : await api.clearApiKey()
    if (
      !next ||
      typeof next.apiKeyConfigured !== 'boolean' ||
      typeof next.envKeyConfigured !== 'boolean'
    ) {
      return { ok: false, error: new Error(HOST_ONLY_KEY_ERROR) }
    }
    return { ok: true, status: next }
  } catch (error) {
    return { ok: false, error }
  }
}

/** Key status of this computer, plus the draft the key row edits. Local host only. */
export function useDeepSeekCredentials() {
  const t = useTranslate()
  const [status, setStatus] = useState<DeepSeekCredentialsStatus | null>(null)
  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [credentialBusy, setCredentialBusy] = useState(false)
  // Late reads belong to the current request, not one a mutation superseded.
  const readGeneration = useRef(0)

  useEffect(() => {
    const request = ++readGeneration.current
    void window.api.deepseekCredentials
      .getStatus()
      .then((next) => {
        if (request === readGeneration.current) {
          setStatus(next)
        }
      })
      .catch(() => {
        if (request === readGeneration.current) {
          setStatus(null)
        }
      })
    return () => {
      readGeneration.current += 1
    }
  }, [credentialBusy])

  const updateCredential = async (action: 'save' | 'clear'): Promise<void> => {
    setCredentialBusy(true)
    const outcome = await applyCredentialUpdate(window.api.deepseekCredentials, action, apiKeyDraft)
    setCredentialBusy(false)
    if (outcome.ok) {
      setStatus(outcome.status)
      if (action === 'save') {
        setApiKeyDraft('')
        toast.success(
          t('auto.components.settings.DeepSeekAccountsSection.keySaved', 'DeepSeek API key saved.')
        )
      }
      return
    }
    toast.error(
      t(
        'auto.components.settings.DeepSeekAccountsSection.keySaveFailed',
        'DeepSeek API key update failed.'
      ),
      {
        description: outcome.error instanceof Error ? outcome.error.message : String(outcome.error)
      }
    )
  }

  return {
    status,
    apiKeyDraft,
    setApiKeyDraft,
    credentialBusy,
    saveApiKey: () => updateCredential('save'),
    clearApiKey: () => updateCredential('clear')
  }
}
