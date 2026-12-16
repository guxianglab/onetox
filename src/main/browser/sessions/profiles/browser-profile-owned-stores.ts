import { forgetBrowserSiteDisplay } from '../../site-settings/display/browser-site-display-store'
import { forgetBrowserSitePermissions } from '../../site-settings/permissions/browser-site-permission-store'
import { forgetBrowserSessionCookies } from '../../cookies/session-restore/browser-session-cookie-route-restore'

/** Drops everything OneTox stores per browser profile outside its Chromium partition. */
export function forgetBrowserProfileOwnedStores(profileId: string): boolean {
  forgetBrowserSitePermissions(profileId)
  forgetBrowserSiteDisplay(profileId)
  forgetBrowserSessionCookies(profileId)
  return true
}
