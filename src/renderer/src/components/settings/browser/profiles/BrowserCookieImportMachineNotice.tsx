import { DropdownMenuLabel } from '../../../ui/dropdown-menu'
import { useAppStore } from '../../../../store/index'
import { useTranslate } from '@/i18n/use-translate'
import { joinSentences } from '../../../../../../shared/text/sentence-joining'
import type { BrowserPageCookieImportRoute } from '@/store/slices/browser/browser-slice-contract'

// Name the import machine for remote pages: it chooses the browser inventory and receives permission prompts. Local imports need no notice.
export function BrowserCookieImportMachineNotice({
  pageRoute = null
}: {
  /** Set when a page imports into its own jar; Settings imports follow the Settings host. */
  pageRoute?: BrowserPageCookieImportRoute | null
}): React.JSX.Element | null {
  const t = useTranslate()
  const settingsBrowsersHost = useAppStore((s) => s.detectedBrowsersHost)
  // A server's This-device jar: its agents always drive these pages but never get the cookies.
  if (pageRoute?.kind === 'client-host') {
    return <RoutedPageCookieImportNotice hostLabel={pageRoute.hostLabel} hostAgentsCanBrowse />
  }
  if (pageRoute || !settingsBrowsersHost) {
    return null
  }
  if (settingsBrowsersHost.machine === 'client') {
    return (
      <RoutedPageCookieImportNotice
        hostLabel={settingsBrowsersHost.hostLabel}
        hostAgentsCanBrowse
      />
    )
  }
  return (
    <>
      <DropdownMenuLabel>
        {t(
          'auto.components.BrowserCookieImportMachineNotice.remoteLabel',
          'Browsers on {{value0}}',
          { value0: settingsBrowsersHost.hostLabel }
        )}
      </DropdownMenuLabel>
      <p className="max-w-60 px-2 pb-1.5 text-[11px] leading-4 text-muted-foreground">
        {t(
          'auto.components.BrowserCookieImportMachineNotice.remoteNoteRemoteStorage',
          'Imports read browsers on {{value0}}. Cookies are stored on that machine, and a permission prompt may appear on its screen.',
          { value0: settingsBrowsersHost.hostLabel }
        )}
      </p>
    </>
  )
}

/** A jar on this desktop that pages of another host use; that host's agents get the sign-ins, not the cookies. */
function RoutedPageCookieImportNotice({
  hostLabel,
  hostAgentsCanBrowse
}: {
  hostLabel: string
  hostAgentsCanBrowse: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <DropdownMenuLabel>
        {t('browser.cookieImport.routedPage.label', 'Browsers on this device')}
      </DropdownMenuLabel>
      <p className="max-w-60 px-2 pb-1.5 text-[11px] leading-4 text-muted-foreground">
        {joinSentences([
          t(
            'browser.cookieImport.routedPage.destination',
            'Imports into the browser for {{host}}.',
            { host: hostLabel }
          ),
          hostAgentsCanBrowse
            ? t(
                'browser.cookieImport.routedPage.hostAgents',
                'Agents on {{host}} can use these sign-ins, but can’t read the cookies.',
                { host: hostLabel }
              )
            : ''
        ])}
      </p>
    </>
  )
}
