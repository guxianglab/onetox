import { join } from 'node:path'
import type { Repo } from '../../../shared/repository/repo-types'
import type {
  SkillDeletePlan,
  SkillDeleteRequest,
  SkillDeleteResult
} from '../../../shared/skills/deletion/skill-delete-contract'
import { deleteSkills, previewSkillDeletion, type SkillDeleteServiceInput } from './skill-deletion'
import type { ResolvedSkillDiscoveryTarget } from '../discovery/skill-discovery-target'
import { nativeSkillInstallFilesystem } from '../filesystem/skill-install-filesystem'
import type { SkillProviderRootOverrides } from '../providers/skill-provider-destinations'

/** IPC and runtime RPC resolve the same host, roots and filesystem. */
export type SkillDeleteRequestDependencies = {
  repos: () => readonly Repo[]
  resolveProviderRootOverrides?: (
    target: ResolvedSkillDiscoveryTarget
  ) => Promise<SkillProviderRootOverrides | undefined>
  /** `app.getPath('userData')`; the skill-install state root hangs off it. */
  userDataPath: string
}

async function serviceInput(
  request: SkillDeleteRequest,
  target: ResolvedSkillDiscoveryTarget,
  dependencies: SkillDeleteRequestDependencies
): Promise<SkillDeleteServiceInput> {
  const providerRootOverrides = await dependencies.resolveProviderRootOverrides?.(target)
  return {
    request,
    target,
    repos: dependencies.repos(),
    ...(providerRootOverrides ? { providerRootOverrides } : {}),
    filesystem: nativeSkillInstallFilesystem,
    stateDirectory: join(dependencies.userDataPath, 'skill-installs')
  }
}

export async function previewSkillDeleteRequest(
  request: SkillDeleteRequest,
  target: ResolvedSkillDiscoveryTarget,
  dependencies: SkillDeleteRequestDependencies
): Promise<SkillDeletePlan> {
  return previewSkillDeletion(await serviceInput(request, target, dependencies))
}

export async function runSkillDeleteRequest(
  request: SkillDeleteRequest,
  target: ResolvedSkillDiscoveryTarget,
  dependencies: SkillDeleteRequestDependencies
): Promise<SkillDeleteResult> {
  return deleteSkills(await serviceInput(request, target, dependencies))
}
