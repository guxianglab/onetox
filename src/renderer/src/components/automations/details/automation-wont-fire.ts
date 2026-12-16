import { translate } from '@/i18n/i18n'
import type { Bot } from '../../../../../shared/bot-types'
import type { BotConnectors } from '../../../../../shared/bot-event-sources'
import {
  hasAutomationSchedule,
  type AutomationEventTrigger
} from '../../../../../shared/automation-event-triggers'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'

type ListedBot = BotConnectors & Pick<Bot, 'id'> & { hostId?: ExecutionHostId }

type ListedAutomation = {
  bot?: { botId: string }
  on?: readonly AutomationEventTrigger[]
  dtstart: number
}

/** "Paused while signed out of OneTox" when the bot's host isn't signed in, so its events reach it
 *  through no OneTox Cloud. A missing connector isn't known here: the host's bot record no longer
 *  carries per-connector state, so a rule the cloud can't deliver just never fires. */
export function automationWontFire<B extends ListedBot>(
  automation: ListedAutomation,
  bots: readonly B[],
  signedOut = false
): { bot: B; label: string; needsConnector: boolean } | null {
  const owner = bots.find((entry) => entry.id === automation.bot?.botId)
  if (
    signedOut &&
    owner &&
    (owner.hostId ?? LOCAL_EXECUTION_HOST_ID) === LOCAL_EXECUTION_HOST_ID &&
    (automation.on?.length ?? 0) > 0
  ) {
    const label = hasAutomationSchedule(automation)
      ? translate(
          'bots.cloudSignIn.automationScheduledOnly',
          'Runs on its schedule only: its events are paused while signed out of OneTox'
        )
      : translate('bots.cloudSignIn.automationPaused', 'Paused while signed out of OneTox')
    return { bot: owner, label, needsConnector: false }
  }
  return null
}
