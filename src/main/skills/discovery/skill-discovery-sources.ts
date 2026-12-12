import { homedir } from 'node:os'
import { basename, join, type posix } from 'node:path'
import type {
  SkillDiscoverySource,
  SkillProvider,
  SkillSourceKind
} from '../../../shared/skills/discovery/skills'
import type { AgentType } from '../../../shared/agent-status/contracts/agent-status-types'
import type { Repo } from '../../../shared/repository/repo-types'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../shared/execution-host/execution-host'
import type { SkillProviderRootOverrides } from '../providers/skill-provider-destinations'
import { stablePathId } from './skill-discovery-classification'

export type SkillScanRoot = Omit<SkillDiscoverySource, 'exists' | 'skippedReason'>
type SkillDiscoveryPathApi = Pick<typeof posix, 'basename' | 'join'>

function source(
  id: string,
  label: string,
  path: string,
  sourceKind: SkillSourceKind,
  providers: SkillProvider[],
  owner: AgentType | null
): SkillScanRoot {
  return { id, label, path, sourceKind, providers, owner }
}

// Home folders these agents also read; they install into the canonical `~/.agents/skills` root.
const HOME_SKILL_FOLDERS: readonly (readonly [AgentType, string, readonly string[]])[] = [
  ['opencode', 'OpenCode home', ['.config', 'opencode', 'skills']]
]

// Project folders these agents also read; they install into the canonical `.agents/skills` root.
const PROJECT_SKILL_FOLDERS: readonly (readonly [AgentType, string, SkillProvider[]])[] = [
  ['opencode', '.opencode', ['agent-skills']]
]

export function buildSkillDiscoverySources(
  args: {
    homeDir?: string
    cwd?: string
    repos?: Repo[]
    includeCwd?: boolean
    pathApi?: SkillDiscoveryPathApi
    providerRootOverrides?: SkillProviderRootOverrides
    /** A bot home's linked-project skills folder, which every chat of that bot loads. */
    linkedSkillsFolder?: string
  } = {}
): SkillScanRoot[] {
  const pathApi = args.pathApi ?? { basename, join }
  const home = args.homeDir ?? homedir()
  const cwd = args.cwd ?? process.cwd()
  const roots: SkillScanRoot[] = [
    source(
      'home-agents',
      'Agent skills home',
      pathApi.join(home, '.agents', 'skills'),
      'home',
      ['agent-skills'],
      null
    ),
    ...HOME_SKILL_FOLDERS.map(([owner, label, segments]) =>
      source(
        `home-${owner}`,
        label,
        pathApi.join(home, ...segments),
        'home',
        ['agent-skills'],
        owner
      )
    )
  ]

  const projectPaths = new Set<string>()
  for (const repo of args.repos ?? []) {
    // Why: runtime-owned repos can have no legacy connectionId while their
    // paths are meaningful only on a remote host.
    if (getRepoExecutionHostId(repo) !== LOCAL_EXECUTION_HOST_ID) {
      continue
    }
    projectPaths.add(repo.path)
  }
  if (args.includeCwd !== false) {
    projectPaths.add(cwd)
  }

  for (const repoPath of projectPaths) {
    const label = `Repo ${pathApi.basename(repoPath)}`
    roots.push(
      source(
        `repo-agents-${stablePathId(repoPath)}`,
        `${label} .agents`,
        pathApi.join(repoPath, '.agents', 'skills'),
        'repo',
        ['agent-skills'],
        null
      ),
      ...PROJECT_SKILL_FOLDERS.map(([owner, folder, providers]) =>
        source(
          `repo-${owner}-${stablePathId(repoPath)}`,
          `${label} ${folder}`,
          pathApi.join(repoPath, folder, 'skills'),
          'repo',
          providers,
          owner
        )
      )
    )
  }
  if (args.linkedSkillsFolder) {
    roots.push(...linkedSkillsFolderSources(args.linkedSkillsFolder, pathApi))
  }

  return roots
}

function linkedSkillsFolderSources(
  folder: string,
  pathApi: SkillDiscoveryPathApi
): SkillScanRoot[] {
  const id = stablePathId(folder)
  return [
    source(
      `linked-agents-${id}`,
      'Linked projects',
      pathApi.join(folder, 'skills'),
      'repo',
      ['agent-skills'],
      null
    )
  ]
}
