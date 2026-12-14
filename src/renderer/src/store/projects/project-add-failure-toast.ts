import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { ERROR_TOAST_DURATION } from '../repos/repo-state'

export function toastProjectAddFailure(err: unknown): void {
  const message = err instanceof Error ? err.message : String(err)
  toast.error(translate('auto.store.slices.repos.c6e022ddfc', 'Failed to add project'), {
    description: message,
    duration: ERROR_TOAST_DURATION
  })
}
