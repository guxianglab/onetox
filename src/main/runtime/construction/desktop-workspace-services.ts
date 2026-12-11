import type { Store } from '../../persistence/loading-store/store'
import type { OrcaRuntimeService } from '../orca-runtime'
import { ArtifactCloudService } from '../../artifacts/artifact-cloud-service'
import { SkillCloudService } from '../../skills/cloud/skill-cloud-package-service'
import { isArtifactSharingEnabled } from '../../../shared/artifacts/artifact-sharing-gate'

export function configureDesktopCloudServices(
  runtime: OrcaRuntimeService,
  getSettings: () => ReturnType<Store['getSettings']> | undefined,
  userDataPath: string
): void {
  runtime.setArtifactService(
    new ArtifactCloudService(userDataPath, () => isArtifactSharingEnabled(getSettings()))
  )
  runtime.setSkillCloudService(new SkillCloudService(userDataPath))
}
