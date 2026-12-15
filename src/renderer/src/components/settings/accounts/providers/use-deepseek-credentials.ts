import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import type { DeepSeekCredentialsStatus } from '../../../../../../shared/agent-accounts/usage-credentials/deepseek-credentials-status'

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
    try {
      const next =
        action === 'save'
          ? await window.api.deepseekCredentials.saveApiKey(apiKeyDraft.trim())
          : await window.api.deepseekCredentials.clearApiKey()
      setStatus(next)
      if (action === 'save') {
        setApiKeyDraft('')
        toast.success(
          t('auto.components.settings.DeepSeekAccountsSection.keySaved', 'DeepSeek API key saved.')
        )
      }
    } catch (error) {
      toast.error(
        t(
          'auto.components.settings.DeepSeekAccountsSection.keySaveFailed',
          'DeepSeek API key update failed.'
        ),
        {
          description: error instanceof Error ? error.message : String(error)
        }
      )
    } finally {
      setCredentialBusy(false)
    }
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
