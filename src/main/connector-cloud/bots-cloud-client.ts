// A bot's Linear and GitHub links, as the signed-in account sees them in Orca Cloud.
import { z } from 'zod'
import { BOT_CLOUD_DESKTOP_ERRORS, type BotCloudResult } from '../../shared/connector-cloud-result'
import {
  BOT_LINEAR_OFF,
  ConnectorLinearMembersResponse,
  ConnectorLinearState
} from '../../shared/connector-bot-linear-contract'
import {
  BOT_GITHUB_OFF,
  ConnectorGitHubState,
  ConnectorGitHubUsersResponse
} from '../../shared/connector-bot-github-contract'
import {
  ConnectorAccessRequest,
  ConnectorAccessRequestList,
  type BotAccessDecision
} from '../../shared/connector-bot-access-contract'
import {
  CONNECTOR_PATHS,
  type ConnectorConnectSource
} from '../../shared/connectors/connector-cloud-contract'
import {
  ConnectorConnectRedeemRequestSchema,
  ConnectorConnectRedeemSchema,
  ConnectorConnectStartRequestSchema,
  ConnectorConnectStartSchema
} from '../../shared/connector-contract/connect-messages'
import { botsCloudAnswer as answer, offAnswer } from './bots-cloud-answer'
import { connectorLinksClient } from './connector-links-cloud-client'
import type { ConnectorCloud } from './connector-cloud'
import type { ConnectorResult } from './connector-cloud-request'

const linearAnswer = offAnswer(BOT_LINEAR_OFF)
const gitHubAnswer = offAnswer(BOT_GITHUB_OFF)
const SOURCE_ANSWERS: Partial<
  Record<ConnectorConnectSource, <T>(result: ConnectorResult<T>) => BotCloudResult<T>>
> = {
  linear: linearAnswer,
  github: gitHubAnswer
}

function sourceAnswer(
  source: ConnectorConnectSource
): <T>(result: ConnectorResult<T>) => BotCloudResult<T> {
  return SOURCE_ANSWERS[source] ?? answer
}

/** A cloud with bots off, or from before access requests, has none to list. */
function accessListAnswer(
  result: ConnectorResult<ConnectorAccessRequestList>
): BotCloudResult<ConnectorAccessRequestList> {
  return !result.ok && result.status === 404 && result.error === null
    ? { ok: true, value: { requests: [] } }
    : answer(result)
}

export function botsCloudClient(cloud: Pick<ConnectorCloud, 'call'>) {
  const linearWorkspace = (workspaceId: string): string =>
    `${CONNECTOR_PATHS.linear}/workspaces/${encodeURIComponent(workspaceId)}`
  return {
    linearState: async () =>
      linearAnswer(
        await cloud.call(`${CONNECTOR_PATHS.linear}/state`, undefined, ConnectorLinearState, {
          method: 'GET'
        })
      ),
    unlinkLinear: async (workspaceId: string) =>
      linearAnswer(
        await cloud.call(linearWorkspace(workspaceId), undefined, z.undefined(), {
          method: 'DELETE'
        })
      ),
    linearMembers: async (workspaceId: string, query: string) =>
      linearAnswer(
        await cloud.call(
          `${linearWorkspace(workspaceId)}/members?q=${encodeURIComponent(query)}`,
          undefined,
          ConnectorLinearMembersResponse,
          { method: 'GET' }
        )
      ),
    /** Null clears it, so a request naming no bot asks which one. */
    setLinearDefaultBot: async (workspaceId: string, botId: string | null) =>
      linearAnswer(
        await cloud.call(
          `${linearWorkspace(workspaceId)}/default-bot`,
          { v: 1, botId },
          z.undefined(),
          { method: 'PUT' }
        )
      ),
    /** Starts the one-trip sign-in; it returns to `loopback` or, without one, to orca://<source>/link. */
    startConnect: async (
      source: ConnectorConnectSource,
      options: {
        loopback: { port: number; nonce: string } | null
        switchAccount: boolean
        loginKey?: string
        addAccess?: { workspace?: string }
      }
    ) =>
      sourceAnswer(source)(
        await cloud.call(
          `${CONNECTOR_PATHS[source]}/connect`,
          // The contract's own check: a loopback whole or not at all, switchAccount only when set.
          ConnectorConnectStartRequestSchema.parse({
            v: 1,
            ...(options.loopback
              ? { loopbackPort: options.loopback.port, loopbackNonce: options.loopback.nonce }
              : {}),
            ...(options.switchAccount ? { switchAccount: true } : {}),
            ...(options.loginKey ? { loginKey: options.loginKey } : {}),
            ...(options.addAccess ? { addAccess: options.addAccess } : {})
          }),
          ConnectorConnectStartSchema
        )
      ),
    /** Spends the trip's one-time result and links its account, in one step. */
    redeemConnect: async (source: ConnectorConnectSource, result: string) =>
      sourceAnswer(source)(
        await cloud.call(
          `${CONNECTOR_PATHS[source]}/connect/redeem`,
          ConnectorConnectRedeemRequestSchema.parse({ v: 1, result }),
          ConnectorConnectRedeemSchema
        )
      ),
    /** The account's pending access requests, newest first. */
    accessRequests: async () =>
      accessListAnswer(
        await cloud.call(CONNECTOR_PATHS.accessRequests, undefined, ConnectorAccessRequestList, {
          method: 'GET'
        })
      ),
    /** Opens a request from the owner's link, once; the cloud refuses any other account, and leaves a token for a bot not in botIds unspent. */
    redeemAccessRequest: async (token: string, botIds: readonly string[]) =>
      answer(
        await cloud.call(
          `${CONNECTOR_PATHS.accessRequests}/redeem`,
          { v: 1, token, botIds },
          ConnectorAccessRequest
        )
      ),
    decideAccessRequest: async (requestId: string, decision: BotAccessDecision) =>
      answer(
        await cloud.call(
          `${CONNECTOR_PATHS.accessRequests}/${encodeURIComponent(requestId)}/decision`,
          { v: 1, decision },
          z.undefined()
        )
      ),
    /** The account's linked Linear and GitHub people. */
    links: connectorLinksClient(cloud),
    githubState: async () =>
      gitHubAnswer(
        await cloud.call(`${CONNECTOR_PATHS.github}/state`, undefined, ConnectorGitHubState, {
          method: 'GET'
        })
      ),
    /** One linked GitHub user; none unlinks the account as an older cloud does. */
    unlinkGitHub: async (userId?: string) =>
      gitHubAnswer(
        await cloud.call(
          `${CONNECTOR_PATHS.github}/link${userId ? `?userId=${encodeURIComponent(userId)}` : ''}`,
          undefined,
          z.undefined(),
          { method: 'DELETE' }
        )
      ),
    githubUsers: async (query: string) =>
      gitHubAnswer(
        await cloud.call(
          `${CONNECTOR_PATHS.github}/users?q=${encodeURIComponent(query)}`,
          undefined,
          ConnectorGitHubUsersResponse,
          { method: 'GET' }
        )
      ),
    /** Null clears it, so a comment naming none asks which one; `userId` picks the linked user. */
    setGitHubDefaultBot: async (botId: string | null, userId?: string) =>
      gitHubAnswer(
        await cloud.call(
          `${CONNECTOR_PATHS.github}/default-bot`,
          userId ? { v: 1, botId, userId } : { v: 1, botId },
          z.undefined(),
          { method: 'PUT' }
        )
      )
  }
}

export type BotsCloudClient = ReturnType<typeof botsCloudClient>

/** Runs `run` as the signed-in account; signed out, answers so without calling the cloud. */
export async function withBotsCloudClient<T>(
  cloud: Pick<ConnectorCloud, 'call'> | null,
  run: (client: BotsCloudClient) => Promise<BotCloudResult<T>>
): Promise<BotCloudResult<T>> {
  return cloud
    ? await run(botsCloudClient(cloud))
    : { ok: false, error: BOT_CLOUD_DESKTOP_ERRORS.signedOut }
}
