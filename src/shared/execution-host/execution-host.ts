import type { GlobalSettings } from '../settings/global-settings-types'
import type { Repo } from '../repository/repo-types'
import type { Worktree } from '../worktree/types'

export const LOCAL_EXECUTION_HOST_ID = 'local'
export const ALL_EXECUTION_HOSTS_SCOPE = 'all'

export type ExecutionHostKind = 'local' | 'runtime'
export type ExecutionHostId = typeof LOCAL_EXECUTION_HOST_ID | `runtime:${string}`

export type ExecutionHostScope = typeof ALL_EXECUTION_HOSTS_SCOPE | ExecutionHostId

/** Whether work at this location runs natively on this machine, in a folder this process can read. */
export function isNativeLocalLocation(location: {
  executionHostId: string
  wslDistro: string | null
}): boolean {
  return location.executionHostId === LOCAL_EXECUTION_HOST_ID && location.wslDistro === null
}

export type ParsedExecutionHost =
  | { kind: 'local'; id: typeof LOCAL_EXECUTION_HOST_ID }
  | { kind: 'runtime'; id: `runtime:${string}`; environmentId: string }

export function getCurrentLocalPlatform(): NodeJS.Platform | null {
  const globalNavigator = (globalThis as { navigator?: { userAgent?: string; platform?: string } })
    .navigator
  const userAgent = globalNavigator?.userAgent || globalNavigator?.platform || ''
  if (/Windows/i.test(userAgent)) {
    return 'win32'
  }
  if (/Mac/i.test(userAgent)) {
    return 'darwin'
  }
  if (/Linux|X11/i.test(userAgent)) {
    return 'linux'
  }
  return typeof process === 'undefined' ? null : process.platform
}

export function getLocalExecutionHostLabel(platform: NodeJS.Platform | null = null): string {
  const localPlatform = platform ?? getCurrentLocalPlatform()
  if (localPlatform === 'darwin') {
    return 'Local Mac'
  }
  if (localPlatform === 'win32') {
    return 'Local Windows'
  }
  if (localPlatform === 'linux') {
    return 'Local Linux'
  }
  return 'This computer'
}

/** Trims a stored id; blank is absent, since no write path normalizes it. */
export function normalizeHostPart(value: string | null | undefined): string | null {
  return value?.trim() || null
}

/** Legacy `ssh:<target>` spelling for migration readers and wire-compat comparisons; not an ExecutionHostId any more. */
export function toSshExecutionHostId(targetId: string): string {
  return `ssh:${encodeURIComponent(targetId)}`
}

/**
 * Decodes the legacy `ssh:<target>` host spelling that {@link parseExecutionHostId} no longer
 * reads, with the removed parser's exact rules (trim; reject empty or `|`-bearing encodings; the
 * decoded target must be non-empty). Null for every other value. Migration readers use this so
 * persisted legacy rows keep matching; it never produces an {@link ExecutionHostId}.
 */
export function parseSshExecutionHostTargetId(value: string | null | undefined): string | null {
  const normalized = normalizeHostPart(value)
  if (!normalized?.startsWith('ssh:')) {
    return null
  }
  const encoded = normalized.slice(4)
  if (!encoded || encoded.includes('|')) {
    return null
  }
  try {
    const decoded = decodeURIComponent(encoded)
    return decoded || null
  } catch {
    return null
  }
}

/**
 * Legacy `connectionId` spelling: absent means this machine. A present value named an SSH target that
 * this build no longer serves (fail-closed), so it maps to the never-dialed unresolved-owner sentinel
 * instead of local: routing and equality checks must refuse, never execute on this machine.
 */
export function getConnectionExecutionHostId(
  connectionId: string | null | undefined
): ExecutionHostId {
  return connectionId ? UNRESOLVED_OWNER_HOST_ID : LOCAL_EXECUTION_HOST_ID
}

export function toRuntimeExecutionHostId(environmentId: string): `runtime:${string}` {
  return `runtime:${encodeURIComponent(environmentId)}`
}

// Renderer lacks target.owner, so deterministic prefixes identify hidden plumbing; main shares this prefix.
// Only recipe VMs use runtime-ssh-: each provision replaces their address/filesystem. Main hides targets by owner.
export const RUNTIME_OWNED_SSH_TARGET_ID_PREFIX = 'runtime-ssh-'
/** Machine-provider targets: owned like recipe VMs, but persistent, so not `runtime-ssh-`. */
export const MACHINE_SSH_TARGET_ID_PREFIX = 'machine-'

/** A recipe VM's target, whose address and filesystem are replaced every provision. */
export function isRuntimeOwnedSshTargetId(targetId: string | null | undefined): boolean {
  return typeof targetId === 'string' && targetId.startsWith(RUNTIME_OWNED_SSH_TARGET_ID_PREFIX)
}

/** Renderer identifies owned plumbing by id because owner is unavailable; direct dialing would dispose its owner’s session. */
export function isOwnedSshTargetId(targetId: string | null | undefined): boolean {
  return (
    isRuntimeOwnedSshTargetId(targetId) ||
    (typeof targetId === 'string' && targetId.startsWith(MACHINE_SSH_TARGET_ID_PREFIX))
  )
}

const LOCAL_PARSED_EXECUTION_HOST: ParsedExecutionHost = Object.freeze({
  kind: 'local',
  id: LOCAL_EXECUTION_HOST_ID
})
const PARSED_EXECUTION_HOST_CACHE_LIMIT = 256
const parsedExecutionHostCache = new Map<string, ParsedExecutionHost>()

function parsePrefixedExecutionHost(normalized: string): ParsedExecutionHost | null {
  if (!normalized.startsWith('runtime:')) {
    return null
  }
  const encoded = normalized.slice(8)
  // An unencoded | would rebind composeWorktreeHostIdentity’s first-delimiter alias to another host.
  if (!encoded || encoded.includes('|')) {
    return null
  }
  try {
    const decoded = decodeURIComponent(encoded)
    if (!decoded) {
      return null
    }
    return Object.freeze({
      kind: 'runtime',
      id: `runtime:${encoded}` as const,
      environmentId: decoded
    })
  } catch {
    return null
  }
}

export function parseExecutionHostId(value: string | null | undefined): ParsedExecutionHost | null {
  if (value === LOCAL_EXECUTION_HOST_ID) {
    return LOCAL_PARSED_EXECUTION_HOST
  }
  if (typeof value !== 'string') {
    return null
  }
  const exactCached = parsedExecutionHostCache.get(value)
  if (exactCached) {
    return exactCached
  }
  const normalized = normalizeHostPart(value)
  if (!normalized) {
    return null
  }
  if (normalized === LOCAL_EXECUTION_HOST_ID) {
    return LOCAL_PARSED_EXECUTION_HOST
  }
  const cached = normalized !== value ? parsedExecutionHostCache.get(normalized) : undefined
  if (cached) {
    return cached
  }
  const parsed = parsePrefixedExecutionHost(normalized)
  if (!parsed) {
    return null
  }
  if (parsedExecutionHostCache.size >= PARSED_EXECUTION_HOST_CACHE_LIMIT) {
    const oldest = parsedExecutionHostCache.keys().next().value
    if (oldest !== undefined) {
      parsedExecutionHostCache.delete(oldest)
    }
  }
  parsedExecutionHostCache.set(normalized, parsed)
  return parsed
}

/** Re-encodes the decoded target so equivalent spellings (e.g. `runtime:wsl:x` and `runtime:wsl%3Ax`) match catalog ids. */
export function canonicalExecutionHostId(value: string | null | undefined): ExecutionHostId | null {
  if (value === LOCAL_EXECUTION_HOST_ID) {
    return LOCAL_EXECUTION_HOST_ID
  }
  const parsed = parseExecutionHostId(value)
  if (parsed?.kind === 'runtime') {
    return toRuntimeExecutionHostId(parsed.environmentId)
  }
  return parsed?.id ?? null
}

/** True only for an explicit local host id; absent or unparsable ids return false. */
export function isLocalExecutionHost(value: string | null | undefined): boolean {
  return parseExecutionHostId(value)?.kind === 'local'
}

export function isRemoteExecutionHostId(value: string | null | undefined): boolean {
  return (parseExecutionHostId(value)?.kind ?? 'local') !== 'local'
}

/** Conflict sentinel uses runtime spelling to prevent local treatment; no environment owns it and it must never be dialed. */
export const UNRESOLVED_OWNER_HOST_ID = 'runtime:unresolved-owner' satisfies ExecutionHostId

export function isUnresolvedOwnerHostId(value: string | null | undefined): boolean {
  return parseExecutionHostId(value)?.id === UNRESOLVED_OWNER_HOST_ID
}

/** {@link parseExecutionHostId} for transports: the unresolved-owner sentinel is not a host. */
export function parseRoutableExecutionHostId(
  value: string | null | undefined
): ParsedExecutionHost | null {
  const parsed = parseExecutionHostId(value)
  return parsed?.id === UNRESOLVED_OWNER_HOST_ID ? null : parsed
}

export function normalizeExecutionHostId(value: string | null | undefined): ExecutionHostId | null {
  return parseExecutionHostId(value)?.id ?? null
}

export function normalizeExecutionHostScope(value: string | null | undefined): ExecutionHostScope {
  const normalized = normalizeHostPart(value)
  if (!normalized || normalized === ALL_EXECUTION_HOSTS_SCOPE) {
    return ALL_EXECUTION_HOSTS_SCOPE
  }
  return normalizeExecutionHostId(normalized) ?? ALL_EXECUTION_HOSTS_SCOPE
}

// An omitted request scope means this host; share the rule so renderer and callers agree on fan-out.
export function requestedExecutionHostScope(value: string | null | undefined): ExecutionHostScope {
  return normalizeExecutionHostScope(value ?? LOCAL_EXECUTION_HOST_ID)
}

export function normalizeVisibleExecutionHostIds(
  value: readonly string[] | null | undefined
): ExecutionHostId[] | null {
  if (!Array.isArray(value)) {
    return null
  }
  const ids: ExecutionHostId[] = []
  const seen = new Set<ExecutionHostId>()
  for (const raw of value) {
    const id = normalizeExecutionHostId(raw)
    if (!id || seen.has(id)) {
      continue
    }
    seen.add(id)
    ids.push(id)
  }
  return ids.length > 0 ? ids : null
}

export function normalizeExecutionHostOrder(
  value: readonly string[] | null | undefined
): ExecutionHostId[] {
  const normalized = normalizeVisibleExecutionHostIds(value)
  return normalized ?? []
}

// Wire readers supply strings; this function owns invalid-id interpretation. A legacy `ssh:`
// host spelling or `connectionId` is unreachable ownership in this build: it maps to the
// never-routable unresolved-owner sentinel, never to this machine.
export function getRepoExecutionHostId(repo: {
  connectionId?: string | null
  executionHostId?: string | null
}): ExecutionHostId {
  const executionHostId = normalizeExecutionHostId(repo.executionHostId)
  if (executionHostId) {
    return executionHostId
  }
  if (parseSshExecutionHostTargetId(repo.executionHostId)) {
    return UNRESOLVED_OWNER_HOST_ID
  }
  return getConnectionExecutionHostId(normalizeHostPart(repo.connectionId))
}

/** True only for catalog-local files; unknown hosts, a stale connectionId, or a legacy `ssh:` host beside local cannot prove locality. */
export function isRepoOnCatalogHost(repo: {
  connectionId?: string | null
  executionHostId?: string | null
}): boolean {
  const executionHostId = normalizeHostPart(repo.executionHostId)
  return (
    (executionHostId === null || executionHostId === LOCAL_EXECUTION_HOST_ID) &&
    normalizeHostPart(repo.connectionId) === null &&
    parseSshExecutionHostTargetId(repo.executionHostId) === null
  )
}

/** Legacy automation migration distinguished an SSH stamp from a legacy dial target; the `ssh:` host variant is removed, so no repo is SSH-only. */
export function isRepoSshOnlyHost(_repo: Pick<Repo, 'connectionId' | 'executionHostId'>): boolean {
  return false
}

/**
 * The SSH target behind an execution host id, if any. The `ssh:` host variant is removed from this
 * build (fail-closed for legacy data), so this is always null; kept because wire-compat readers and
 * legacy migration code still ask.
 */
export function getSshTargetIdForExecutionHost(
  _executionHostId: string | null | undefined
): string | null {
  return null
}

/** The SSH target this client may dial for a row's files; the removed `ssh:` variant never dials, so always null. */
export function getRepoDialableSshTargetId(
  _repo: Pick<Repo, 'connectionId' | 'executionHostId'>
): string | null {
  return null
}

// Resolve both legacy connectionId and unified ssh:<target> ownership or SSH-only rows would execute locally.
// A connectionId beside local contradicts ownership and is ignored. Beside runtime:<env>, it names that environment’s nested SSH target.
// Keep nested targets for transcript/SSH-status reads (selectRuntimeAwareSshStatus); dropping them misclassifies remote files as local.
// This identifies the filesystem’s SSH target. Client PTY/Git routing must use getRepoDialableSshTargetId, since nested targets require an environment too.
export function getRepoSshConnectionId(
  repo: Pick<Repo, 'connectionId' | 'executionHostId'>
): string | null {
  const host = parseExecutionHostId(getRepoExecutionHostId(repo))
  return host?.kind === 'runtime' ? normalizeHostPart(repo.connectionId) : null
}

/** Resolve both SSH spellings for routing checks; a raw connectionId never reads as local, and the removed `ssh:` spelling is gone. */
export function getRepoRoutingConnectionId(
  repo: Pick<Repo, 'connectionId' | 'executionHostId'>
): string | null {
  return normalizeHostPart(repo.connectionId)
}

export function getWorktreeExecutionHostId(
  worktree: Pick<Worktree, 'hostId'>,
  repo: Pick<Repo, 'connectionId' | 'executionHostId'> | undefined,
  defaultHostId: ExecutionHostId = LOCAL_EXECUTION_HOST_ID
): ExecutionHostId {
  // Snapshots can identify a more precise owner than the repo; share precedence across sidebar decisions.
  return worktree.hostId ?? getRepoExecutionHostIdOrDefault(repo, defaultHostId)
}

/** A repo's explicit execution owner; repos without one belong to the focused/default host. */
export function getRepoExecutionHostIdOrDefault(
  repo: Pick<Repo, 'connectionId' | 'executionHostId'> | undefined,
  defaultHostId: ExecutionHostId
): ExecutionHostId {
  return repo?.connectionId || repo?.executionHostId ? getRepoExecutionHostId(repo) : defaultHostId
}

export function getSettingsFocusedExecutionHostId(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined
): ExecutionHostId {
  const runtimeEnvironmentId = normalizeHostPart(settings?.activeRuntimeEnvironmentId)
  return runtimeEnvironmentId
    ? toRuntimeExecutionHostId(runtimeEnvironmentId)
    : LOCAL_EXECUTION_HOST_ID
}

export function getExecutionHostLabel(id: ExecutionHostScope | null | undefined): string {
  if (id === ALL_EXECUTION_HOSTS_SCOPE) {
    return 'All hosts'
  }
  const parsed = parseExecutionHostId(id)
  if (!parsed) {
    // An invalid id denotes one unknown host, not All hosts. Keep English consistent with other non-i18n host labels.
    return 'Unknown host'
  }
  switch (parsed.kind) {
    case 'local':
      return getLocalExecutionHostLabel()
    case 'runtime':
      return parsed.environmentId
  }
}
