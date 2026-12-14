import type { SkillDiscoverySource } from '../../../shared/skills/discovery/skills'
import type { Repo } from '../../../shared/repository/repo-types'

/** SSH repos this host cannot read, reported so the gap is visible instead of silent (#11466).
 *  No SSH target is served in this variant, so no repo yields a remote skill source. */
export function buildRemoteRepoSkillSources(_repos: readonly Repo[]): SkillDiscoverySource[] {
  return []
}
