import { isWebClientLocation } from '../../../app-shell/platform/web-client-location'

/** The desktop's own OS is Windows; a web client has no Windows shell to hand paths to. */
export function isWindowsDesktopClient(): boolean {
  if (isWebClientLocation() || typeof navigator === 'undefined') {
    return false
  }
  return navigator.userAgent.includes('Windows')
}
