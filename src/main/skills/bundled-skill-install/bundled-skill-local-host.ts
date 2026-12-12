import { join } from 'node:path'
import {
  isSkillInstallProviderId,
  type SkillInstallProviderId
} from '../../../shared/skills/installation/skill-install-providers'
import { detectInstalledAgentsWithShellPathHydration } from '../../preflight/installed-agent-detection'
import type { BundledSkillServiceInput } from './bundled-skill-installation'
import type { BundledSkillTargetRequest } from './bundled-skill-targets'

export type BundledSkillSelection = {
  names?: readonly string[]
  force?: readonly string[] | 'all'
  installedOnly?: boolean
}

/** App and CLI share host/agent resolution so previews cannot disagree. */
export async function localBundledSkillInput(options: {
  userDataPath: string
  destination: BundledSkillTargetRequest['destination']
  /** `--agent`; detected on this host when omitted. */
  agents?: readonly SkillInstallProviderId[]
  /** Added to the detected agents, e.g. a default agent the PATH probe misses. */
  includeAgent?: SkillInstallProviderId
  selection: BundledSkillSelection
}): Promise<BundledSkillServiceInput> {
  const { destination, selection } = options
  const agents = options.agents ?? [
    ...new Set([
      ...(await detectInstalledAgentsWithShellPathHydration()).filter(isSkillInstallProviderId),
      ...(options.includeAgent ? [options.includeAgent] : [])
    ])
  ]
  return {
    destination,
    agents,
    stateDirectory: join(options.userDataPath, 'skill-installs'),
    ...(selection.names ? { names: selection.names } : {}),
    ...(selection.force ? { force: selection.force } : {}),
    ...(selection.installedOnly ? { installedOnly: true } : {})
  }
}
