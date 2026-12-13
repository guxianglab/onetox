// Redacted push notification ids: producer ids encode worktree paths, pane keys, hosts, and
// automation names, so a dismiss push carries an opaque digest instead.
import { createHash } from 'node:crypto'

export const REDACTED_MOBILE_PUSH_NOTIFICATION_ID_PREFIX = 'redacted:'

/**
 * Deterministic so a dismiss push still matches its alert on the phone.
 */
export function redactedMobilePushNotificationId(notificationId: string): string {
  return `${REDACTED_MOBILE_PUSH_NOTIFICATION_ID_PREFIX}${createHash('sha256').update(notificationId).digest('hex')}`
}
