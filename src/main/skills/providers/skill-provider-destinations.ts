import { join } from 'node:path'
import {
  isSkillInstallProviderId,
  SKILL_INSTALL_PROVIDERS,
  type SkillInstallProviderId
} from '../../../shared/skills/installation/skill-install-providers'

export type SkillProviderDestination = {
  provider: SkillInstallProviderId
  readsCanonicalRoot: boolean
  rootPath: string
}

export type SkillProviderRootOverrides = Partial<Record<SkillInstallProviderId, string>>

export function resolveSkillProviderDestinations(input: {
  scope: 'global' | 'workspace'
  homeDirectory: string
  workspaceDirectory?: string
  detectedProviders: readonly string[]
  providerRootOverrides?: SkillProviderRootOverrides
}): SkillProviderDestination[] {
  const detected = new Set(input.detectedProviders.filter(isSkillInstallProviderId))
  const scopeRoot = input.scope === 'global' ? input.homeDirectory : input.workspaceDirectory
  if (!scopeRoot) {
    throw new Error('skill-install-workspace-required')
  }
  const destinations: SkillProviderDestination[] = []
  const canonicalRoot = join(scopeRoot, '.agents', 'skills')
  for (const provider of SKILL_INSTALL_PROVIDERS) {
    if (!detected.has(provider.id)) {
      continue
    }
    const overriddenRoot =
      input.scope === 'global' ? input.providerRootOverrides?.[provider.id] : undefined
    destinations.push({
      provider: provider.id,
      readsCanonicalRoot: true,
      rootPath: overriddenRoot ?? canonicalRoot
    })
  }
  return destinations
}
