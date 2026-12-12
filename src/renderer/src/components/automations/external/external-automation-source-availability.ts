import type { ExternalAutomationManager } from '../../../../../shared/automations/external/external-automation'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

export function getExternalAutomationActionDisabledMessage(
  args: {
    manager: ExternalAutomationManager
    providerLabel?: string
    actionInProgress?: boolean
  },
  t: Translate = translate
): string | null {
  if (args.actionInProgress) {
    return t(
      'auto.components.automations.externalActionDisabled.actionInProgress',
      'Another automation action is still running.'
    )
  }
  if (args.manager.canManage) {
    return null
  }
  const provider = args.providerLabel ?? 'OpenClaw'
  return (
    args.manager.error ??
    t(
      'auto.components.automations.externalActionDisabled.cannotManageLocally',
      '{{provider}} cannot manage automations on this machine.',
      { provider }
    )
  )
}
