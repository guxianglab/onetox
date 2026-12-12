import type { Repo } from '../../../shared/repository/repo-types'
import type {
  SkillDiscoveryResult,
  SkillDiscoveryTarget
} from '../../../shared/skills/discovery/skills'
import { clearSkillRootScanCache, discoverSkills } from './skill-native-discovery'
import type { SkillProviderRootOverrides } from '../providers/skill-provider-destinations'
import { stablePathId } from './skill-discovery-classification'
import { skillScanSourceKinds } from './skill-discovery-source-filter'
import { getRepoExecutionHostId } from '../../../shared/execution-host/execution-host'
import { isSkillRootUnavailableError, SkillScanCoalescer } from './skill-scan-coalescer'

const MAX_CACHED_SKILL_TARGETS = 32

type TargetScanObservation = { kind: 'native'; result: SkillDiscoveryResult }
const targetScans = new SkillScanCoalescer<TargetScanObservation>(MAX_CACHED_SKILL_TARGETS)

/** Invalidate whole-target and root scans after disk mutations. */
export function clearSkillDiscoveryCaches(): void {
  targetScans.clear()
  clearSkillRootScanCache()
}

export type ResolvedSkillDiscoveryTarget = {
  kind: 'native-host'
  cwd: string | undefined
  /** The cwd is a bot's home: its linked-project skills folder is scanned too. */
  linkedSkillsFolder?: string
  names?: string[]
  sourceKinds?: SkillDiscoveryTarget['sourceKinds']
}

export async function resolveSkillDiscoveryTarget(
  target: SkillDiscoveryTarget | undefined
): Promise<ResolvedSkillDiscoveryTarget> {
  const projectRuntime = target?.projectRuntime
  if (projectRuntime?.status === 'repair-required') {
    throw new Error(
      `Project runtime requires repair before skill discovery: ${projectRuntime.repair.reason}`
    )
  }
  return {
    kind: 'native-host',
    cwd: target?.cwd?.trim() || undefined,
    ...(target?.names ? { names: target.names } : {}),
    ...(target?.sourceKinds ? { sourceKinds: target.sourceKinds } : {})
  }
}

// Repo sets widen native discovery; digest paths to bound key size.
function repoDigest(repos: readonly Repo[]): string {
  return stablePathId(
    repos
      // Execution host changes which repos are locally scannable even when their paths match.
      .map((repo) => `${getRepoExecutionHostId(repo)}\0${repo.path}`)
      .sort((left, right) => left.localeCompare(right, 'en'))
      // NUL cannot occur in paths, preventing ambiguous joined repo lists.
      .join('\0')
  )
}

// Keys use exact paths — lowercasing would alias two roots that are distinct on Linux.
function scanKey(
  target: ResolvedSkillDiscoveryTarget,
  repos: readonly Repo[],
  providerRootOverrides: SkillProviderRootOverrides | undefined
): string {
  const providerRoots = Object.entries(providerRootOverrides ?? {}).sort(([left], [right]) =>
    left.localeCompare(right)
  )
  const names = target.names?.slice().sort() ?? null
  const sourceKinds = target.sourceKinds?.slice().sort() ?? null
  return JSON.stringify([
    'native',
    target.cwd ?? null,
    target.linkedSkillsFolder ?? null,
    target.cwd ? null : repoDigest(repos),
    providerRoots,
    names,
    sourceKinds
  ])
}

export async function discoverSkillsOnTarget(
  target: ResolvedSkillDiscoveryTarget,
  repos: readonly Repo[],
  options: {
    refresh?: boolean
    providerRootOverrides?: SkillProviderRootOverrides
  } = {}
): Promise<SkillDiscoveryResult> {
  const refresh = options.refresh === true
  try {
    const outcome = await targetScans.run(
      scanKey(target, repos, options.providerRootOverrides),
      { ttlMs: 0, refresh },
      async (): Promise<TargetScanObservation> => {
        const result = await (target.cwd
          ? discoverSkills({
              repos: [],
              cwd: target.cwd,
              ...(target.linkedSkillsFolder
                ? { linkedSkillsFolder: target.linkedSkillsFolder }
                : {}),
              refresh,
              ...(target.names ? { names: target.names } : {}),
              ...(target.sourceKinds ? { sourceKinds: target.sourceKinds } : {}),
              providerRootOverrides: options.providerRootOverrides
            })
          : discoverSkills({
              repos: [...repos],
              refresh,
              ...(target.names ? { names: target.names } : {}),
              ...(target.sourceKinds ? { sourceKinds: target.sourceKinds } : {}),
              providerRootOverrides: options.providerRootOverrides
            }))
        return { kind: 'native', result }
      }
    )
    return outcome.value.result
  } catch (error) {
    if (!isSkillRootUnavailableError(error)) {
      throw error
    }
    // A failed target scan has no partial answer; zero skills would falsely imply uninstall. Preserve retryable error.
    throw new Error('Skill discovery is still reading a slow location. Try again.', {
      cause: error
    })
  }
}
