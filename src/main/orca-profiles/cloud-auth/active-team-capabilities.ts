import type { OrcaCloudCapabilities } from '../../../shared/orca-profiles/orca-cloud-capabilities'
import {
  getGoverningTeamCapabilities,
  type OrcaCloudTeamFeatureFlag
} from '../../../shared/orca-profiles/orca-cloud-team-policy'
import type { OrcaManagedAuthGateState } from '../../../shared/orca-profiles/orca-managed-policy'
import { evaluateManagedAuthGate } from '../../../shared/orca-profiles/orca-managed-auth-gate'
import type {
  OrcaCloudOrgSummary,
  OrcaProfileSummary
} from '../../../shared/orca-profiles/orca-profiles'
import { getManagedPolicyState } from '../managed-policy/managed-policy-state'

// Enterprise hard-slim build: cloud sessions were removed (Wave 3). The gate keeps the session
// shape it read so team/managed policy plumbing still typechecks; no session is ever stored, so
// every read below resolves to "no cloud session", as an offline enterprise install always saw.
type ActiveTeamSession = {
  identity?: { userId: string; cloudProfileId: string }
  capabilities: OrcaCloudCapabilities
  organizations?: OrcaCloudOrgSummary[]
  /** Present in stored sessions; retained in the shape for readers that still name them. */
  accessToken?: string
  refreshToken?: string
  expiresAt?: number
}

type ActiveTeamProfile = {
  root: string
  profile: OrcaProfileSummary
  session: ActiveTeamSession | undefined
  sessionRevision: number
}

let active: ActiveTeamProfile | undefined
let queued = false
const listeners = new Set<() => void>()

/** Sessions stamped with another user's identity are never used for this profile's account. */
function sessionBelongsToProfile(
  session: Pick<ActiveTeamSession, 'identity'>,
  cloud: { userId: string } | undefined
): boolean {
  return !session.identity || !cloud || session.identity.userId === cloud.userId
}

function getActiveCloudSession(): ActiveTeamSession | undefined {
  const cloud = active?.profile.cloud
  const session = active?.session
  return cloud && session && sessionBelongsToProfile(session, cloud) ? session : undefined
}

/** The active profile's authenticated account, fenced by the session owner's clear. */
export function getActiveOrcaSessionAccount(): string | null {
  return getActiveCloudSession() ? (active?.profile.cloud?.userId ?? null) : null
}

export function getActiveTeamCapabilities(): OrcaCloudCapabilities | undefined {
  return getGoverningTeamCapabilities(getActiveCloudSession()?.capabilities)
}

/** A flag of the signed-in account's own session (not only a governing team's). */
export function isActiveCloudFlagOn(flag: string): boolean {
  const flags = getActiveCloudSession()?.capabilities?.flags
  return flags !== undefined && flags !== null && Object.hasOwn(flags, flag) && flags[flag] === true
}

export function getActivePolicyRefreshState(): 'governed' | 'member' | 'personal' | undefined {
  const session = getActiveCloudSession()
  if (!session) {
    return undefined
  }
  if (getGoverningTeamCapabilities(session.capabilities)) {
    return 'governed'
  }
  return session.organizations?.length || active?.profile.cloud?.activeOrgId ? 'member' : 'personal'
}

export function getActiveTeamProfileScope():
  | { profileId: string; userId: string; cloudProfileId: string; root: string }
  | undefined {
  const profile = active?.profile
  if (active && profile?.cloud && getActiveTeamCapabilities()) {
    return {
      profileId: profile.id,
      userId: profile.cloud.userId,
      cloudProfileId: profile.cloud.cloudProfileId,
      root: active.root
    }
  }
  return undefined
}

export function initializeActiveTeamProfile(
  root: string,
  profile: OrcaProfileSummary
): (session: ActiveTeamSession | undefined) => void {
  const candidate: ActiveTeamProfile = { root, profile, session: undefined, sessionRevision: 0 }
  active = candidate
  return (session) => {
    if (active === candidate && candidate.sessionRevision === 0) {
      observeActiveTeamSession(root, profile.id, session)
    }
  }
}

export function observeActiveTeamProfile(root: string, profile: OrcaProfileSummary): void {
  if (active?.root !== root) {
    return
  }
  if (active.profile.id !== profile.id) {
    active = { root, profile, session: undefined, sessionRevision: 0 }
  } else {
    active.profile = profile
  }
  notify()
}

export function observeActiveTeamSession(
  root: string,
  profileId: string,
  session: ActiveTeamSession | undefined
): void {
  if (active?.root !== root || active.profile.id !== profileId) {
    return
  }
  active.session = session
    ? {
        identity: session.identity,
        capabilities: session.capabilities,
        organizations: session.organizations
      }
    : undefined
  active.sessionRevision++
  notify()
}

function notify(): void {
  if (queued || listeners.size === 0) {
    return
  }
  queued = true
  queueMicrotask(() => {
    queued = false
    for (const listener of listeners) {
      listener()
    }
  })
}

export function onTeamCapabilitiesInvalidated(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getActiveManagedAuthGate(now = Date.now()): OrcaManagedAuthGateState | undefined {
  const loadState = getManagedPolicyState()
  if (loadState.status === 'none') {
    return undefined
  }
  const session = getActiveCloudSession()
  const cloud = active?.profile.cloud
  return evaluateManagedAuthGate(
    loadState,
    {
      state: cloud && session ? 'connected' : cloud ? 'reconnect-required' : 'local',
      cloud,
      organizations: session?.organizations,
      capabilities: session?.capabilities
    },
    now
  )
}

export function isActiveManagedAuthBlocked(now = Date.now()): boolean {
  return getActiveManagedAuthGate(now)?.blocked === true
}

/** Epoch ms when the active managed session's offline grace window expires, if currently unblocked. */
export function getActiveManagedOfflineGraceExpiryAt(now = Date.now()): number | undefined {
  const gate = getActiveManagedAuthGate(now)
  if (!gate || gate.blocked) {
    return undefined
  }
  const refreshedAt = getActiveCloudSession()?.capabilities?.refreshedAt
  if (typeof refreshedAt !== 'number' || !Number.isFinite(refreshedAt)) {
    return undefined
  }
  return refreshedAt + gate.offlineGraceHours * 60 * 60 * 1000
}

export function isTeamFeatureBlocked(flag: OrcaCloudTeamFeatureFlag): boolean {
  if (isActiveManagedAuthBlocked()) {
    return true
  }
  return getActiveTeamCapabilities()?.flags[flag] === false
}

export function onTeamFeatureBlockChanged(
  flag: OrcaCloudTeamFeatureFlag,
  listener: (blocked: boolean) => void
): () => void {
  let blocked = isTeamFeatureBlocked(flag)
  return onTeamCapabilitiesInvalidated(() => {
    const next = isTeamFeatureBlocked(flag)
    if (next !== blocked) {
      blocked = next
      listener(blocked)
    }
  })
}
