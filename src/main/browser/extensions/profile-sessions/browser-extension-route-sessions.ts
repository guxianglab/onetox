import { app, type Session } from 'electron'
import { routedLocalBrowserProfileId } from '../../sessions/profiles/browser-session-local-profile'
import { browserSessionRegistry } from '../../sessions/profiles/browser-session-registry'
import { browserRouteSessionRegistry } from '../../routing/sessions/browser-route-session-runtime'
import { enforceBrowserRouteWebRtcPolicy } from '../../network/egress/browser-route-webrtc-policy'
import { linkBrowserExtensionRouteProfile } from './browser-extension-route-profiles'
import { isBrowserExtensionSidePanelGuest } from '../side-panel/browser-extension-side-panel-guests'

/**
 * The extension profile id for a This-device page's session of the server's Default profile: the
 * local profile it stands for, as its saved passwords use. Null for any other session, server
 * profiles included, whose extensions live on the server.
 */
export function linkBrowserExtensionsToRouteSession(webSession: Session): string | null {
  const partition = browserRouteSessionRegistry.getPartitionForSession(webSession)
  // A routed session is never a profile's own, so no scan over the saved profiles.
  const sourceProfileId = partition ? routedLocalBrowserProfileId(webSession) : null
  const source = sourceProfileId ? browserSessionRegistry.getProfile(sourceProfileId) : null
  if (!partition || !source) {
    return null
  }
  ensureServerRouteExtensionWebRtcGuard()
  return linkBrowserExtensionRouteProfile(partition, source)
}

let webRtcGuardInstalled = false
// Why: the route fences only the pages it registers; extension popups, windows and side panels in
// its session need the same proxied-only WebRTC.
function ensureServerRouteExtensionWebRtcGuard(): void {
  if (webRtcGuardInstalled) {
    return
  }
  webRtcGuardInstalled = true
  app.on('web-contents-created', (_event, contents) => {
    if (
      (contents.getType() !== 'webview' || isBrowserExtensionSidePanelGuest(contents)) &&
      browserRouteSessionRegistry.getPartitionForSession(contents.session)
    ) {
      enforceBrowserRouteWebRtcPolicy(contents, () => {})
    }
  })
}
