import type {
  SkillCloudDownloadGrant,
  SkillCloudInstallTarget,
  SkillCloudOperation,
  SkillCloudOptions,
  SkillCloudOwnedShare,
  SkillCloudPackageDetails,
  SkillCloudPublishRequest,
  SkillCloudPublishResult,
  SkillCloudShare,
  SkillCloudVersion
} from '../../../shared/skills/sharing/skill-cloud-contract'

function unshareable(): { status: 'unconfigured'; message: string } {
  return {
    status: 'unconfigured',
    // Enterprise hard-slim build: the OneTox Cloud package routes were removed, so no request
    // is ever issued. The CLI and renderer surface this as "sharing is not configured".
    message: 'Skill cloud sharing is not available in this build.'
  }
}

/**
 * Enterprise hard-slim build: the OneTox Cloud skill-package routes were removed (Wave 3).
 * The method surface stays so the runtime skill commands and IPC handlers keep typechecking;
 * every operation answers `unconfigured` and nothing in this class touches the network.
 */
export class SkillCloudService {
  constructor(_userDataPath: string) {}

  async publish(
    _request: SkillCloudPublishRequest
  ): Promise<SkillCloudOperation<SkillCloudPublishResult>> {
    return unshareable()
  }

  publishVersion(
    _request: SkillCloudPublishRequest
  ): Promise<SkillCloudOperation<SkillCloudVersion>> {
    return Promise.resolve(unshareable())
  }

  createShare(
    _packageId: string,
    _request: SkillCloudOptions & {
      pinnedVersionId?: string
      idempotencyKey?: string
      signal?: AbortSignal
    }
  ): Promise<SkillCloudOperation<SkillCloudShare>> {
    return Promise.resolve(unshareable())
  }

  resolveShare(
    _shareId: string,
    _options: SkillCloudOptions
  ): Promise<SkillCloudOperation<{ id: string; version: SkillCloudVersion }>> {
    return Promise.resolve(unshareable())
  }

  createDownloadGrant(
    _shareId: string,
    _options: SkillCloudOptions & { versionId?: string; installTarget?: SkillCloudInstallTarget }
  ): Promise<SkillCloudOperation<SkillCloudDownloadGrant>> {
    return Promise.resolve(unshareable())
  }

  createPackageVersionDownloadGrant(
    _packageId: string,
    _versionId: string,
    _options: SkillCloudOptions & { installTarget?: SkillCloudInstallTarget }
  ): Promise<SkillCloudOperation<SkillCloudDownloadGrant>> {
    return Promise.resolve(unshareable())
  }

  getPackage(
    _packageId: string,
    _options: SkillCloudOptions
  ): Promise<SkillCloudOperation<SkillCloudPackageDetails>> {
    return Promise.resolve(unshareable())
  }

  /** Id of the caller's live package with this name; null when the name is free. */
  findOwnedPackageId(_name: string, _options: SkillCloudOptions) {
    return Promise.resolve<SkillCloudOperation<string | null>>(unshareable())
  }

  listOwnedShares(
    _options: SkillCloudOptions
  ): Promise<SkillCloudOperation<SkillCloudOwnedShare[]>> {
    return Promise.resolve(unshareable())
  }

  revokeShare(_shareId: string, _options: SkillCloudOptions): Promise<SkillCloudOperation<void>> {
    return Promise.resolve(unshareable())
  }

  deletePackage(
    _packageId: string,
    _options: SkillCloudOptions
  ): Promise<SkillCloudOperation<void>> {
    return Promise.resolve(unshareable())
  }
}
