// The owner's "Review in Orca" for a bot access request, redeemed on whichever connected computer has the bot.
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { BOT_ACCESS_LINK_COPY } from '../../../shared/bots/bot-access-link-copy'
import {
  redeemOnFirstHost,
  resolveAccessRequestNotHere
} from '../../../shared/bots/bot-link-resolution'
import type { BotAccessRedeemOutcome } from '../../../shared/connector-bot-access-contract'
import { reviewAccessRequest } from './bot-access-requests'
import { readLiveBotHostIds } from './bot-catalog-snapshot'
import { botHostTarget } from './bot-hosts'
import { botLinkHostAnswers, sayUnreachable } from './bot-link-open'

/** The owner's "Review in Orca": each connected computer in turn, until the one with the request's bot takes it. */
export async function openAccessRequestLink(token: string): Promise<void> {
  const outcome = await redeemOnFirstHost(readLiveBotHostIds(), (hostId) =>
    callRuntimeRpc<BotAccessRedeemOutcome>(botHostTarget(hostId), 'bots.access.redeem', {
      token
    }).catch((): BotAccessRedeemOutcome => ({ kind: 'failed' }))
  )
  if (outcome.kind === 'redeemed') {
    reviewAccessRequest({ ...outcome.request, hostId: outcome.hostId })
    return
  }
  if (outcome.kind === 'not-here') {
    const notHere = resolveAccessRequestNotHere(botLinkHostAnswers())
    if (notHere.kind === 'unreachable') {
      sayUnreachable(notHere.hostIds)
      return
    }
  }
  toast.error(
    outcome.kind === 'not-owner'
      ? translate('bots.accessRequest.notOwner', BOT_ACCESS_LINK_COPY.notOwner)
      : outcome.kind === 'expired'
        ? translate('bots.accessRequest.expired', BOT_ACCESS_LINK_COPY.expired)
        : outcome.kind === 'not-here'
          ? translate('bots.accessRequest.notHere', BOT_ACCESS_LINK_COPY.notHere)
          : translate('bots.accessRequest.failed', BOT_ACCESS_LINK_COPY.failed)
  )
}
