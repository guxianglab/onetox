import {
  applyClaudePluginManifestNames,
  discoverClaudePluginSkillInstalls
} from './claude-plugin-skill-sources'
import type { SkillScanRoot } from './skill-discovery-sources'

/** Skill roots of the plugins Claude loads for a workspace. */
export async function discoverPluginSkillSources(args: {
  homeDir: string
  cwd: string
  signal?: AbortSignal
}): Promise<SkillScanRoot[]> {
  const claude = await discoverClaudePluginSkillInstalls(args).then((installs) =>
    applyClaudePluginManifestNames(installs, args.signal)
  )
  return [...claude]
}
