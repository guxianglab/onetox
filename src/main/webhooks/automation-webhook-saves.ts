// An automation save that names a webhook: the Orca Cloud hook relay is gone, so a NEW webhook
// rule has nothing to mint it and is refused; a rule kept from earlier stays until it is deleted.
import {
  isWebhookTrigger,
  type AutomationEventTrigger
} from '../../shared/automation-event-triggers'
import type { Automation } from '../../shared/automations/automation-definition'
import type { Bot } from '../../shared/bot-types'

export class AutomationWebhookSaves {
  /**
   * The bot, as the event rule check reads it: this build hosts no connector, so it hears no
   * webhook triggers and nothing here is signed out of a relay that no longer exists.
   */
  hearing(
    bot: Bot
  ): Bot & { webhooks: boolean; cloudSignedOut: boolean; signInServer?: string | null } {
    return { ...bot, webhooks: false, cloudSignedOut: false }
  }

  /**
   * Saves a bot automation's rules. A new webhook rule (one with no hook id yet) is refused —
   * nothing mints webhook hooks any more — while a rule an earlier save kept stays untouched.
   */
  async save<T>(
    _owner: { botId: string; current?: Automation } | null,
    next: AutomationEventTrigger[] | undefined,
    write: (on: AutomationEventTrigger[] | undefined, newId?: string) => Promise<T>
  ): Promise<T> {
    const fresh = (next ?? []).find((trigger) => isWebhookTrigger(trigger) && !trigger.id)
    if (fresh) {
      throw new Error('Webhook triggers need Orca Cloud, which this build does not connect.')
    }
    return await write(next)
  }
}
