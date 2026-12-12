import type React from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '../../ui/button'
import { useTranslate } from '@/i18n/use-translate'

// Do not deep-link to /stargazers: GitHub 404s that page for users without repo write access.
const ORCA_GITHUB_URL = 'https://github.com/stablyai/orca'

/** The About group's quiet Star action, on the header's right edge. */
export function GeneralSupportStarAction(): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button
      type="button"
      variant="ghost-muted"
      size="xs"
      onClick={() => void window.api.shell.openUrl(ORCA_GITHUB_URL)}
      aria-label={t(
        'auto.components.settings.GeneralSupportSection.6922c1fa2b',
        'Star Orca on GitHub'
      )}
    >
      <ExternalLink />
      {t('auto.components.settings.GeneralSupportSection.964acc6bb4', 'Star')}
    </Button>
  )
}
