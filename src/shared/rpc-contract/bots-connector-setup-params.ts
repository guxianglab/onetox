// `bots.linear.*`, `bots.github.*`, `bots.lark.*`, `bots.links.*` and `bots.connect.*` params.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { GITHUB_ID_PATTERN, GITHUB_LOGIN_PATTERN } from '../connector-bot-github-contract'
import { LarkRegionSchema } from '../connector-bot-lark-contract'
import { CONNECTOR_CONNECT_SOURCES } from '../connectors/connector-return-link-url'
import { CONNECTOR_LINK_SOURCES } from '../connectors/connector-links-contract'

const Id = lazyZodSchema(() => z.string().min(1).max(256))
const Query = lazyZodSchema(() => z.string().max(200))

export const BotLinearWorkspace = lazyZodSchema(() => z.object({ workspaceId: Id }))
export const BotLinearMembers = lazyZodSchema(() => z.object({ workspaceId: Id, query: Query }))
export const BotLinearDefaultBot = lazyZodSchema(() =>
  z.object({ workspaceId: Id, botId: Id.nullable() })
)

export const BotGitHubUsers = lazyZodSchema(() => z.object({ query: Query }))
/** `userId`: one of the account's linked GitHub users; none is the first (an older cloud has one). */
const GitHubUserId = lazyZodSchema(() => z.string().regex(GITHUB_ID_PATTERN).optional())
export const BotGitHubDefaultBot = lazyZodSchema(() =>
  z.object({ botId: Id.nullable(), userId: GitHubUserId })
)
export const BotGitHubUnlink = lazyZodSchema(() => z.object({ userId: GitHubUserId }))

export const BotLarkStartQr = lazyZodSchema(() => z.object({ botId: Id, region: LarkRegionSchema }))
export const BotLarkQrSession = lazyZodSchema(() => z.object({ sessionId: Id }))
export const BotLarkConnectManual = lazyZodSchema(() =>
  z.object({
    botId: Id,
    region: LarkRegionSchema,
    appId: z.string().trim().min(1).max(128),
    appSecret: z.string().trim().min(1).max(256)
  })
)
export const BotLarkAppId = lazyZodSchema(() => z.object({ appId: Id }))
export const BotLarkPeople = lazyZodSchema(() => z.object({ appId: Id, query: Query }))
export const BotLarkDisconnect = lazyZodSchema(() => z.object({ botId: Id, appId: Id }))

const Source = lazyZodSchema(() => z.enum(CONNECTOR_CONNECT_SOURCES))
/** `switchAccount` is "Not you?", which lets the person pick another account. `addAccess` (GitHub):
 *  the trip adds access, for `workspace` if named; a host that has it answers `addAccess: true`. */
export const ConnectorConnectStart = lazyZodSchema(() =>
  z.object({
    source: Source,
    switchAccount: z.boolean(),
    addAccess: z
      .object({ workspace: z.string().regex(GITHUB_LOGIN_PATTERN).optional() })
      .optional(),
    /** The asking device opens the page in its own browser and brings "Open OneTox"'s link back here. */
    returnTo: z.literal('client').optional()
  })
)
export const ConnectorConnectWait = lazyZodSchema(() => z.object({ tripId: z.uuid() }))
export const ConnectorConnectCancel = lazyZodSchema(() => z.object({ source: Source }))
/** The "Open OneTox" fallback's result, from orca://<source>/link; the host checks its shape. */
export const ConnectorConnectRedeemParams = lazyZodSchema(() =>
  z.object({
    source: Source,
    result: z.string().max(512)
  })
)

/** One of the host account's linked GitHub or Linear people. */
export const BotLinkedAccount = lazyZodSchema(() =>
  z.object({
    source: z.enum(CONNECTOR_LINK_SOURCES),
    workspaceId: Id,
    userId: Id
  })
)
