// Enterprise hard-slim build: the OneTox Cloud package routes (/v1/bot-packages, /v1/bot-shares)
// were removed (Wave 3). The client surface stays so the share service, receive flow and runtime
// wiring keep typechecking; every signed-in operation answers `unconfigured` and the signed-out
// reads refuse, so no code path here touches the network.
import * as z from 'zod'
import type {
  SkillCloudOperation,
  SkillCloudOptions
} from '../../../shared/skills/sharing/skill-cloud-contract'
import { BOT_SHARE_ERRORS } from '../../../shared/bots/bot-share-errors'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const Id = lazyZodSchema(() => z.string().regex(ID_PATTERN))

const BotCloudVersionSchema = lazyZodSchema(() =>
  z.object({
    packageId: Id,
    versionId: Id,
    /** The package name, `bot-<id>`. */
    name: z.string(),
    description: z.string(),
    /** The transport manifest's botDigest. */
    packageDigest: z.string(),
    archiveSha256: z.string(),
    compressedBytes: z.number(),
    createdAt: z.string(),
    /** The transport manifest; `displayName` is the bot's own name. */
    manifest: z.looseObject({ displayName: z.string() })
  })
)
export type BotCloudVersion = z.infer<typeof BotCloudVersionSchema>

/** A version as a link serves it: who published it (null when the account has no display name) and when. */
const BotSharedVersionSchema = lazyZodSchema(() =>
  BotCloudVersionSchema.extend({
    publisher: z.object({ displayName: z.string().nullable() }),
    publishedAt: z.string()
  })
)
export type BotSharedVersion = z.infer<typeof BotSharedVersionSchema>

const BotCloudShareSchema = lazyZodSchema(() =>
  z.object({
    id: Id,
    url: z.string(),
    pinnedVersionId: Id
  })
)
export type BotCloudShare = z.infer<typeof BotCloudShareSchema>

const BotCloudOwnedShareSchema = lazyZodSchema(() =>
  BotCloudShareSchema.extend({
    packageId: Id,
    name: z.string(),
    createdAt: z.string(),
    canonical: z.boolean(),
    pinnedVersionId: Id.optional()
  })
)
export type BotCloudOwnedShare = z.infer<typeof BotCloudOwnedShareSchema>

/** A link that no longer serves the version asked about: the owner moved it. */
export type BotShareMoved = { moved: true }

/** Runs a signed-in call; tests pass their own token and address. */
export type BotCloudAuth = <T>(
  operation: (token: string, apiUrl: string) => Promise<T>
) => Promise<SkillCloudOperation<T>>

/** The refusals the owner can act on, as share codes; anything else stays as the cloud sent it. */
export function botShareCloudRefusal(error: unknown): unknown {
  return error
}

export class BotShareClient {
  constructor(_options: { auth: BotCloudAuth; apiUrl?: string; fetcher?: typeof fetch }) {}

  /** Signed in through the active OneTox profile, as skill sharing is. */
  static forProfile(_userDataPath: string, _options: SkillCloudOptions = {}): BotShareClient {
    return new BotShareClient({
      auth: () =>
        Promise.resolve({
          status: 'unconfigured',
          message: BOT_SHARE_ERRORS.unavailable
        })
    })
  }

  /** The owner's bot package with this name; null when there is none. */
  findPackageId(_name: string): Promise<SkillCloudOperation<string | null>> {
    return Promise.resolve({ status: 'unconfigured', message: BOT_SHARE_ERRORS.unavailable })
  }

  /** Uploads and finalizes one archive as a new version; a retry of the same archive gets the
   *  version it already made. */
  publishVersion(_input: {
    packageId: string
    archivePath: string
    archiveSha256: string
    compressedBytes: number
    signal?: AbortSignal
  }): Promise<SkillCloudOperation<BotCloudVersion>> {
    return Promise.resolve({ status: 'unconfigured', message: BOT_SHARE_ERRORS.unavailable })
  }

  /** The package's one link, created or moved to `pinnedVersionId` under the cloud's package lock. */
  canonicalShare(
    _packageId: string,
    _pinnedVersionId: string,
    _idempotencyKey: string
  ): Promise<SkillCloudOperation<BotCloudShare & { created: boolean }>> {
    return Promise.resolve({ status: 'unconfigured', message: BOT_SHARE_ERRORS.unavailable })
  }

  /** Moves a link to a newer version, only from the version the owner last saw it on. Null when the
   *  link is stopped or gone; moved when it no longer serves `expectedVersionId`. */
  repointShare(
    _shareId: string,
    _body: { pinnedVersionId: string; expectedVersionId: string },
    _idempotencyKey: string
  ): Promise<SkillCloudOperation<BotCloudShare | BotShareMoved | null>> {
    return Promise.resolve({ status: 'unconfigured', message: BOT_SHARE_ERRORS.unavailable })
  }

  /** False when the link was already stopped. */
  revokeShare(_shareId: string): Promise<SkillCloudOperation<boolean>> {
    return Promise.resolve({ status: 'unconfigured', message: BOT_SHARE_ERRORS.unavailable })
  }

  listShares(): Promise<SkillCloudOperation<BotCloudOwnedShare[]>> {
    return Promise.resolve({ status: 'unconfigured', message: BOT_SHARE_ERRORS.unavailable })
  }

  /** What a link serves, signed out; nothing is served without the cloud routes. */
  async resolveShare(
    _shareId: string,
    _versionId?: string
  ): Promise<BotSharedVersion | BotShareMoved | null> {
    throw new Error(BOT_SHARE_ERRORS.unavailable)
  }

  /** A short-lived download of exactly `versionId`; nothing is served without the cloud routes. */
  async downloadGrant(
    _shareId: string,
    _versionId: string
  ): Promise<{ grant: unknown; version: BotSharedVersion } | BotShareMoved | null> {
    throw new Error(BOT_SHARE_ERRORS.unavailable)
  }
}
