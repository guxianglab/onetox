import type { TuiAgent } from '../../agent-launch/catalog/tui-agent'

/** Null segments use canonical .agents/skills without a separate placement; IDs match detected Orca agents. */
type SkillInstallProviderEntry = {
  id: TuiAgent
  displayName: string
  globalSegments: readonly string[] | null
  workspaceSegments: readonly string[] | null
  /** Env var relocating the agent's home (skills in `<home>/skills`). */
  homeEnv?: string
}

export const SKILL_INSTALL_PROVIDERS = Object.freeze([
  {
    id: 'codex',
    displayName: 'Codex',
    globalSegments: null,
    workspaceSegments: null
  },
  {
    id: 'claude',
    displayName: 'Claude Code',
    globalSegments: ['.claude', 'skills'],
    workspaceSegments: ['.claude', 'skills'],
    homeEnv: 'CLAUDE_CONFIG_DIR'
  },
  {
    id: 'antigravity',
    displayName: 'Antigravity',
    globalSegments: ['.gemini', 'config', 'skills'],
    workspaceSegments: null
  },
  {
    id: 'opencode',
    displayName: 'OpenCode',
    globalSegments: null,
    workspaceSegments: null
  },
  {
    id: 'opencode2',
    displayName: 'OpenCode 2',
    globalSegments: null,
    workspaceSegments: null
  },
  {
    id: 'dsh',
    displayName: 'DeepSeek Harness',
    globalSegments: null,
    workspaceSegments: null
  }
] satisfies SkillInstallProviderEntry[])

export type SkillInstallProviderDefinition = (typeof SKILL_INSTALL_PROVIDERS)[number]
export type SkillInstallProviderId = SkillInstallProviderDefinition['id']

export function isSkillInstallProviderId(value: string): value is SkillInstallProviderId {
  return SKILL_INSTALL_PROVIDERS.some((provider) => provider.id === value)
}

/** Explicit choices include agents installed later; removal omits choices to clean every previously used root. */
export function resolveRequestedSkillInstallTargets(
  requestedIds?: readonly SkillInstallProviderId[]
): readonly SkillInstallProviderDefinition[] {
  if (!requestedIds || requestedIds.length === 0) {
    return SKILL_INSTALL_PROVIDERS
  }
  const byId = new Map(SKILL_INSTALL_PROVIDERS.map((entry) => [entry.id, entry]))
  return requestedIds
    .map((id) => byId.get(id))
    .filter((entry): entry is SkillInstallProviderDefinition => Boolean(entry))
}
