import type { MobileNotificationEvent } from '../../../notifications/runtime-mobile-notification-controller'

export function createNotificationStreamFilter(includeDesktopSuppressed = false) {
  return (event: MobileNotificationEvent): boolean =>
    includeDesktopSuppressed ||
    event.type !== 'notification' ||
    (event.desktopAllowed !== false && event.legacySocketAllowed !== false)
}
