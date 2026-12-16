import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { ExternalLink, Loader2, Lock, LockOpen, ShieldCheck } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { useAppStore } from '../../../../store/index'
import { Badge } from '../../../ui/badge'
import { Button } from '../../../ui/button'
import { Input } from '../../../ui/input'
import { Label } from '../../../ui/label'
import { SearchableSetting } from '../../section-layout/SearchableSetting'
import { SettingsGroup } from '../../section-layout/SettingsGroup'
import { UnsealedCredentialNotice } from '../../../provider-accounts/UnsealedCredentialNotice'
import { useDeepSeekCredentials } from './use-deepseek-credentials'

const DEEPSEEK_API_KEYS_URL = 'https://platform.deepseek.com/api_keys'

/** The DeepSeek API key row: saved key status, save/replace and forget. Local host only. */
export function DeepSeekAccountsSection(): React.JSX.Element {
  const t = useTranslate()
  const recordFeatureInteraction = useAppStore((s) => s.recordFeatureInteraction)
  const { status, apiKeyDraft, setApiKeyDraft, credentialBusy, saveApiKey, clearApiKey } =
    useDeepSeekCredentials()

  const webClient = isWebClientLocation()
  const detailsUnavailable = webClient || status?.detailsUnavailable === true
  const apiKeyConfigured = status?.apiKeyConfigured === true
  const envKeyConfigured = status?.envKeyConfigured === true
  const unreadable = status?.apiKeyUnreadable
  // A key another OneTox app sealed cannot be replaced here; forgetting it stays allowed.
  const sealedElsewhere = !detailsUnavailable && unreadable === 'sealed-elsewhere'
  const keyEditable = !webClient && !credentialBusy && !sealedElsewhere

  return (
    <div id="accounts-deepseek" className="scroll-mt-6">
      <SettingsGroup
        title={
          <span className="flex items-center gap-2">
            <AgentIcon agent="dsh" size={16} />
            {t('auto.components.settings.DeepSeekAccountsSection.title', 'DeepSeek API')}
          </span>
        }
        description={t(
          'auto.components.settings.DeepSeekAccountsSection.subtitle',
          'Configure the DeepSeek API key.'
        )}
        action={
          <a
            href={DEEPSEEK_API_KEYS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {t('auto.components.settings.DeepSeekAccountsSection.consoleLink', 'Get API key')}
            <ExternalLink className="size-3" />
          </a>
        }
      >
        <div className="flex items-start gap-3 py-3">
          <ShieldCheck
            className={cn(
              'mt-0.5 size-4 shrink-0',
              apiKeyConfigured || envKeyConfigured ? 'text-foreground' : 'text-muted-foreground'
            )}
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            {apiKeyConfigured ? (
              <>
                <p className="text-xs font-medium">
                  {t('auto.components.settings.DeepSeekAccountsSection.keyStored', 'API key saved')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    'auto.components.settings.DeepSeekAccountsSection.keyStoredHelp',
                    'Stored locally on this computer. Takes priority over DEEPSEEK_API_KEY.'
                  )}
                </p>
              </>
            ) : envKeyConfigured ? (
              <>
                <p className="text-xs font-medium">
                  {t(
                    'auto.components.settings.DeepSeekAccountsSection.usingEnv',
                    'Using DEEPSEEK_API_KEY from environment'
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    'auto.components.settings.DeepSeekAccountsSection.usingEnvHelp',
                    'OneTox reads DEEPSEEK_API_KEY from this computer’s environment. Save a key below to override it.'
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-medium">
                  {t(
                    'auto.components.settings.DeepSeekAccountsSection.notConfigured',
                    'No DeepSeek API key linked'
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    'auto.components.settings.DeepSeekAccountsSection.notConfiguredHelp',
                    'Save a DeepSeek API key below, or set DEEPSEEK_API_KEY in your environment.'
                  )}
                </p>
              </>
            )}
          </div>
        </div>

        {webClient ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'auto.components.settings.DeepSeekAccountsSection.hostOnly',
              'Change the DeepSeek API key in the desktop app on the computer running OneTox.'
            )}
          </p>
        ) : null}

        <SearchableSetting
          title={t('auto.components.settings.DeepSeekAccountsSection.keyTitle', 'API key')}
          description={t(
            'auto.components.settings.DeepSeekAccountsSection.keyDescription',
            'Paste an API key from platform.deepseek.com. Stored locally, encrypted when the OS supports it.'
          )}
          keywords={['deepseek', 'dsh', 'api key']}
          className="space-y-2 py-3"
        >
          <div className="flex items-center gap-2">
            <Label htmlFor="deepseek-api-key">
              {t('auto.components.settings.DeepSeekAccountsSection.keyTitle', 'API key')}
            </Label>
            {!detailsUnavailable ? (
              <Badge variant={apiKeyConfigured ? 'secondary' : 'outline'}>
                {apiKeyConfigured ? <Lock className="size-3" /> : <LockOpen className="size-3" />}
                {apiKeyConfigured
                  ? t('auto.components.settings.DeepSeekAccountsSection.saved', 'Saved')
                  : t('auto.components.settings.DeepSeekAccountsSection.notSaved', 'Not saved')}
              </Badge>
            ) : null}
          </div>
          <UnsealedCredentialNotice
            protection={status?.apiKeyProtection ?? null}
            credentialName={t(
              'auto.components.settings.DeepSeekAccountsSection.title',
              'DeepSeek API'
            )}
          />
          {sealedElsewhere ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.components.settings.DeepSeekAccountsSection.sealedElsewhere',
                'Saved by another OneTox app on this computer, which this one cannot read. Change it in that app, or forget it here.'
              )}
            </p>
          ) : unreadable === 'unreadable' ? (
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.components.settings.DeepSeekAccountsSection.unreadableKey',
                'OneTox cannot read the saved key. Replace it or forget it.'
              )}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Input
              id="deepseek-api-key"
              type="password"
              disabled={credentialBusy || !keyEditable}
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              placeholder={t(
                'auto.components.settings.DeepSeekAccountsSection.keyPlaceholder',
                'Paste your DeepSeek API key (sk-...)'
              )}
              spellCheck={false}
              className="flex-1"
            />
            <Button
              size="xs"
              onClick={() => {
                recordFeatureInteraction('usage-tracking')
                void saveApiKey()
              }}
              disabled={!keyEditable || !apiKeyDraft.trim()}
              className="shrink-0"
            >
              {credentialBusy ? <Loader2 className="size-3 animate-spin" /> : null}
              {apiKeyConfigured
                ? t('auto.components.settings.DeepSeekAccountsSection.replace', 'Replace')
                : t('auto.components.settings.DeepSeekAccountsSection.save', 'Save')}
            </Button>
            {apiKeyConfigured ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  recordFeatureInteraction('usage-tracking')
                  void clearApiKey()
                }}
                disabled={credentialBusy || webClient}
                className="shrink-0"
              >
                {t('auto.components.settings.DeepSeekAccountsSection.forgetKey', 'Forget key')}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              'auto.components.settings.DeepSeekAccountsSection.keyHelp',
              'Saved on this computer, encrypted when the OS supports it. Takes priority over DEEPSEEK_API_KEY.'
            )}
          </p>
        </SearchableSetting>
      </SettingsGroup>
    </div>
  )
}
