import { homedir } from 'node:os'
import type { Repo } from '../../../shared/repository/repo-types'
import {
  nativeSkillPathSemantics,
  type SkillPathSemantics
} from '../../../shared/skills/paths/skill-path-containment'
import { discoverClaudePluginSkillSources } from '../discovery/claude-plugin-skill-sources'
import {
  buildSkillDiscoverySources,
  type SkillScanRoot
} from '../discovery/skill-discovery-sources'
import type { ResolvedSkillDiscoveryTarget } from '../discovery/skill-discovery-target'
import type { SkillProviderRootOverrides } from '../providers/skill-provider-destinations'

/** Rebuild roots from target, repos and provider overrides on the delete host; trusting client roots could authorize out-of-root deletion. */
export type SkillDeleteRootSet = {
  roots: SkillScanRoot[]
  semantics: SkillPathSemantics
  /** Translates a host-owned path into the spelling the filesystem accepts. */
  toFilesystemPath: (path: string) => string
}

export async function buildSkillDeleteRootSet(input: {
  target: ResolvedSkillDiscoveryTarget
  repos: readonly Repo[]
  providerRootOverrides?: SkillProviderRootOverrides
  homeDir?: string
}): Promise<SkillDeleteRootSet> {
  const home = input.homeDir ?? homedir()
  const cwd = input.target.cwd
  return {
    roots: [
      // Match discovery's cwd exclusivity and process.cwd fallback; clearing repos alone does not exclude other workspace roots.
      ...buildSkillDiscoverySources({
        homeDir: home,
        ...(cwd ? { cwd } : {}),
        repos: cwd ? [] : [...input.repos],
        providerRootOverrides: input.providerRootOverrides
      }),
      ...(cwd ? await discoverClaudePluginSkillSources({ homeDir: home, cwd }).catch(() => []) : [])
    ],
    semantics: nativeSkillPathSemantics(),
    toFilesystemPath: (path) => path
  }
}
