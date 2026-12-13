import type { OrcaProfileSummary } from '../../../shared/orca-profiles/orca-profiles'
import { initializeManagedPolicy } from '../managed-policy/managed-policy-state'
import { initializeActiveTeamProfile } from './active-team-capabilities'
import { isEnterpriseFeatureEnabled } from '../../../shared/enterprise'

export async function initializeTeamCapabilities(
  userDataPath: string,
  profile: OrcaProfileSummary
): Promise<void> {
  if (!isEnterpriseFeatureEnabled('upstreamCloud')) {
    return
  }
  await initializeManagedPolicy()
  // Enterprise hard-slim build: cloud sessions were removed (Wave 3); only the local active
  // profile gate and the managed policy stay. No stored session is ever read back.
  initializeActiveTeamProfile(userDataPath, profile)
}
