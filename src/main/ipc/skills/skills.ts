import type { Store } from '../../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import {
  SkillDiscoveryTargetSchema,
  type SkillDiscoveryResult,
  type SkillDiscoveryTarget
} from '../../../shared/skills/discovery/skills'
import {
  BundledSkillAutoUpdateRequestSchema,
  LocalBundledSkillExecuteRequestSchema,
  LocalBundledSkillPlanRequestSchema,
  type BundledSkillInstallResult,
  type BundledSkillPlan
} from '../../../shared/skills/bundled/bundled-skill-plan'
import {
  discoverSkillsOnTarget,
  resolveSkillDiscoveryTarget
} from '../../skills/discovery/skill-discovery-target'
import { registerSkillCloudIpcHandlers } from './skill-cloud-ipc-handlers'
import { handleMainWindowSkillIpc } from './skill-ipc-main-window'

export function registerSkillsHandlers(store: Store, runtime?: OrcaRuntimeService): void {
  const discoverResolved = async (
    resolvedTarget: Awaited<ReturnType<typeof resolveSkillDiscoveryTarget>>,
    refresh: boolean,
    readStoppedWslRootsFor?: 'all' | readonly string[]
  ): Promise<SkillDiscoveryResult> =>
    discoverSkillsOnTarget(resolvedTarget, store.getRepos(), {
      providerRootOverrides: await runtime?.resolveSkillDiscoveryProviderRoots(resolvedTarget),
      refresh,
      ...(readStoppedWslRootsFor ? { readStoppedWslRootsFor } : {})
    })
  const discover = async (target?: SkillDiscoveryTarget): Promise<SkillDiscoveryResult> => {
    const parsedTarget = target ? SkillDiscoveryTargetSchema.parse(target) : undefined
    return discoverResolved(
      await resolveSkillDiscoveryTarget(parsedTarget),
      parsedTarget?.refresh === true
    )
  }
  const discoverForUserAct = async (
    target?: SkillDiscoveryTarget,
    skillDirectories?: readonly string[]
  ): Promise<SkillDiscoveryResult> => {
    const parsedTarget = target ? SkillDiscoveryTargetSchema.parse(target) : undefined
    const resolvedTarget = await resolveSkillDiscoveryTarget(parsedTarget)
    return discoverResolved(
      resolvedTarget,
      parsedTarget?.refresh === true,
      skillDirectories ?? 'all'
    )
  }

  handleMainWindowSkillIpc(
    'skills:discover',
    async (_event, target?: SkillDiscoveryTarget): Promise<SkillDiscoveryResult> => discover(target)
  )

  if (!runtime) {
    return
  }
  registerSkillCloudIpcHandlers(runtime, discoverForUserAct)

  // Local host only; paired hosts plan OneTox's skills over RPC.
  handleMainWindowSkillIpc(
    'skills:bundledPlan',
    async (_event, value: unknown): Promise<BundledSkillPlan> =>
      runtime.planLocalBundledSkills(LocalBundledSkillPlanRequestSchema.parse(value ?? {}))
  )
  handleMainWindowSkillIpc(
    'skills:bundledExecute',
    async (_event, value: unknown): Promise<BundledSkillInstallResult> =>
      runtime.executeLocalBundledSkills(LocalBundledSkillExecuteRequestSchema.parse(value))
  )
  handleMainWindowSkillIpc(
    'skills:bundledAutoUpdate',
    async (_event, value: unknown): Promise<BundledSkillInstallResult> =>
      runtime.autoUpdateLocalBundledSkills(BundledSkillAutoUpdateRequestSchema.parse(value))
  )
}
