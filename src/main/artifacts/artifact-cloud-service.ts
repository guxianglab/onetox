import type {
  ArtifactCloudOperation,
  ArtifactCloudOptions,
  ArtifactListItem,
  ArtifactListOptions,
  ArtifactListPage,
  ArtifactPublishResult,
  ArtifactPublishedLink,
  ArtifactWriteRequest
} from '../../shared/artifacts/artifacts'

function unavailable<T>(): ArtifactCloudOperation<T> {
  return {
    status: 'unconfigured',
    // Enterprise hard-slim build: the artifact share service (share.onorca.dev) was removed,
    // so no request is ever issued and every share operation answers "not configured".
    message: 'Artifact sharing is not available in this build.'
  }
}

/**
 * Enterprise hard-slim build: the OneTox Cloud artifact share service was removed (Wave 3).
 * The method surface stays so the runtime artifact controller and IPC keep typechecking;
 * every operation answers `unconfigured` and nothing in this class touches the network.
 */
export class ArtifactCloudService {
  /** Read the publish gate per request; revoking old links remains available when publishing is disabled. */
  constructor(_userDataPath: string, _isSharingEnabled: () => boolean) {}

  list(_options: ArtifactListOptions): Promise<ArtifactCloudOperation<ArtifactListPage>> {
    return Promise.resolve(unavailable())
  }

  getPublishedLink(
    _request: ArtifactCloudOptions & { sourceKey: string }
  ): Promise<ArtifactCloudOperation<ArtifactPublishedLink | null>> {
    return Promise.resolve(unavailable())
  }

  // Keep gate failures asynchronous for callers' promise chains.
  async share(_request: ArtifactWriteRequest): Promise<ArtifactCloudOperation<ArtifactListItem>> {
    return unavailable()
  }

  async publish(
    _request: ArtifactWriteRequest
  ): Promise<ArtifactCloudOperation<ArtifactPublishResult>> {
    return unavailable()
  }

  async update(_request: ArtifactWriteRequest): Promise<ArtifactCloudOperation<ArtifactListItem>> {
    return unavailable()
  }

  unshare(
    _request: ArtifactCloudOptions & { sourceKey: string }
  ): Promise<ArtifactCloudOperation<void>> {
    return Promise.resolve(unavailable())
  }

  delete(_id: string, _options: ArtifactCloudOptions): Promise<ArtifactCloudOperation<void>> {
    return Promise.resolve(unavailable())
  }
}
