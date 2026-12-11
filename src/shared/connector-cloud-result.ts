export const BOT_CLOUD_DESKTOP_ERRORS = {
  signedOut: 'signed_out',
  unreachable: 'cloud_unreachable',
  failed: 'cloud_error'
} as const

export type BotCloudResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; detail?: string }

export function connectorCloudFailure(failure: {
  status: number | null
  error: string | null
}): Extract<BotCloudResult<never>, { ok: false }> {
  const error =
    failure.error ??
    (failure.status === null
      ? BOT_CLOUD_DESKTOP_ERRORS.unreachable
      : BOT_CLOUD_DESKTOP_ERRORS.failed)
  return { ok: false, error }
}
