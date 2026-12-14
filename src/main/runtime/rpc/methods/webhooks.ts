// The webhook surface that outlives the Orca Cloud hook relay: a webhook rule still names its
// automation, so pause and delete work on the automation itself. Reads of hooks and calls went
// with the relay.
import { SHARE_BY_BOT } from '../../../../shared/bots/bot-share-rpc-methods'
import {
  automationWebhookTrigger,
  isWebhookTrigger,
  webhookIsOnlyStart,
  type AutomationEventTrigger
} from '../../../../shared/automation-event-triggers'
import type { Automation } from '../../../../shared/automations/automation-definition'
import { hookIdOfRule } from '../../../../shared/connector-webhook-contract'
import { WebhookDelete, WebhookPause } from '../../../../shared/rpc-contract/webhooks-params'
import { deleteAutomationRecordingCancelledWait } from '../../../bots/bot-wait-cancel'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { defineMethod } from '../core'

function automationOf(runtime: OrcaRuntimeService, hookId: string): Automation {
  const automation = runtime.listAutomationsForScope().automations.find((entry) => {
    const rule = automationWebhookTrigger(entry)
    return rule !== undefined && hookIdOfRule(rule.id) === hookId
  })
  if (!automation) {
    throw new Error('webhook_not_found')
  }
  return automation
}

/** Drops the automation's webhook rule; an automation nothing else starts goes with it. */
function dropWebhookRule<T>(
  automation: Automation,
  writes: {
    setTriggers: (id: string, on: AutomationEventTrigger[]) => T
    remove: (id: string) => T
  }
): T {
  return webhookIsOnlyStart(automation)
    ? writes.remove(automation.id)
    : writes.setTriggers(
        automation.id,
        (automation.on ?? []).filter((trigger) => !isWebhookTrigger(trigger))
      )
}

export const WEBHOOK_METHODS = [
  defineMethod({
    name: 'webhooks.pause',
    permission: 'workspace',
    share: SHARE_BY_BOT,
    params: WebhookPause,
    handler: async ({ hookId, paused }, { runtime }) => {
      const automation = automationOf(runtime, hookId)
      await runtime.updateAutomation(automation.id, { enabled: !paused })
      return { paused }
    }
  }),
  defineMethod({
    name: 'webhooks.delete',
    permission: 'workspace',
    share: 'not-shared',
    params: WebhookDelete,
    handler: async ({ hookId }, { runtime }) => {
      // The cloud deletes the hook once nothing here lists its rule; the relay it answered is gone.
      await dropWebhookRule<Promise<unknown>>(automationOf(runtime, hookId), {
        setTriggers: (id, on) => runtime.updateAutomation(id, { on }),
        remove: (id) => deleteAutomationRecordingCancelledWait(runtime, id, undefined)
      })
      return { removed: true }
    }
  })
]
