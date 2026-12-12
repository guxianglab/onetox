import { dirname, resolve } from 'node:path'
import type {
  SkillInstallResult,
  SkillPlacementResult
} from '../../../shared/skills/installation/skill-install-contract'
import type { DiscoveredSkill, SkillDiscoveryResult } from '../../../shared/skills/discovery/skills'
import { discoverSkills } from '../discovery/skill-native-discovery'
import type { SkillProviderRootOverrides } from '../providers/skill-provider-destinations'

function normalizedPath(path: string): string {
  const normalized = resolve(path)
  return process.platform === 'win32'
    ? normalized.toLocaleLowerCase('en-US')
    : normalized.replace(/\/+$/, '')
}

function unreadableRootPaths(discovery: SkillDiscoveryResult): Set<string> {
  return new Set(
    discovery.sources
      .filter((source) => source.skippedReason === 'unavailable')
      .map((source) => normalizedPath(source.path))
  )
}

/** Verify only roots that answered after install; retained pre-install scans prove no new bytes. Any answered co-owning root still suffices. */
function isAnsweredSkill(
  skill: DiscoveredSkill,
  unreadableRoots: ReadonlySet<string>
): boolean {
  if (unreadableRoots.size === 0) {
    return true
  }
  return (skill.rootPaths ?? [skill.rootPath]).some(
    (rootPath) => !unreadableRoots.has(normalizedPath(rootPath))
  )
}

function placementIsDiscovered(
  discovery: SkillDiscoveryResult,
  placement: SkillPlacementResult,
  skillName: string
): boolean {
  const placementPath = normalizedPath(placement.path)
  const placementRoot = normalizedPath(dirname(placement.path))
  const unreadableRoots = unreadableRootPaths(discovery)
  return discovery.skills.some((skill) => {
    if (skill.name !== skillName) {
      return false
    }
    if (!isAnsweredSkill(skill, unreadableRoots)) {
      return false
    }
    if (normalizedPath(skill.directoryPath) === placementPath) {
      return true
    }
    return (skill.rootPaths ?? [skill.rootPath]).some(
      (root) => normalizedPath(root) === placementRoot
    )
  })
}

async function discoverInstalledSkill(input: {
  name: string
  scope: 'global' | 'workspace'
  homeDirectory: string
  workspaceDirectory?: string
  providerRootOverrides?: SkillProviderRootOverrides
}): Promise<SkillDiscoveryResult> {
  return discoverSkills({
    homeDir: input.homeDirectory,
    repos: [],
    refresh: true,
    ...(input.scope === 'workspace' && input.workspaceDirectory
      ? { cwd: input.workspaceDirectory }
      : { includeCwd: false }),
    ...(input.providerRootOverrides ? { providerRootOverrides: input.providerRootOverrides } : {})
  })
}

export async function verifySkillInstallDiscovery(input: {
  result: SkillInstallResult
  scope: 'global' | 'workspace'
  homeDirectory: string
  workspaceDirectory?: string
  providerRootOverrides?: SkillProviderRootOverrides
  discover?: () => Promise<SkillDiscoveryResult>
}): Promise<SkillInstallResult> {
  const discovery = await (
    input.discover?.() ?? discoverInstalledSkill({ ...input, name: input.result.name })
  ).catch(() => null)
  if (!discovery) {
    return {
      ...input.result,
      status: 'failed',
      errorCategory: 'skill-discovery-verification-failed',
      failure: {
        category: 'provider-placement',
        code: 'skill-discovery-verification-failed',
        retryable: true
      }
    }
  }

  const placements = input.result.placements.map((placement) => {
    if (
      (placement.status !== 'installed' && placement.status !== 'unchanged') ||
      placementIsDiscovered(discovery, placement, input.result.name)
    ) {
      return placement
    }
    return {
      ...placement,
      status: 'failed' as const,
      errorCategory: 'skill-discovery-placement-missing',
      failure: {
        category: 'provider-placement' as const,
        code: 'skill-discovery-placement-missing',
        retryable: true
      }
    }
  })
  const canonical = placements.find((placement) => placement.topology === 'canonical-copy')
  if (!canonical || canonical.status === 'failed') {
    return {
      ...input.result,
      status: 'failed',
      placements,
      errorCategory: 'skill-discovery-canonical-missing',
      failure: {
        category: 'provider-placement',
        code: 'skill-discovery-canonical-missing',
        retryable: true
      }
    }
  }
  return {
    ...input.result,
    status: placements.some(
      (placement) => placement.status === 'failed' || placement.status === 'skipped'
    )
      ? 'partial'
      : input.result.status,
    placements
  }
}
