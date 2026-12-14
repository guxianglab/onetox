import {
  buildBrowserDownloadCollisionCandidate,
  normalizeBrowserDownloadFilename,
  workspaceDownloadFilenameLimit
} from '../../../../shared/browser/downloads/browser-download-filename'
import type { RuntimeFileMutationExpectation } from '../../files/file-mutation-expectation'

/** Names for attempt 0, 1, 2… of a download, all fitted to the pinned workspace host's own limit. */
export function workspaceDownloadCandidateNamer(
  expectation: RuntimeFileMutationExpectation,
  filename: string,
  platform: NodeJS.Platform
): (attempt: number) => string {
  const limit = workspaceDownloadFilenameLimit(platform, expectation.expectedExecutionHostId)
  const safeFilename = normalizeBrowserDownloadFilename(filename, platform, limit)
  return (attempt) => buildBrowserDownloadCollisionCandidate(safeFilename, attempt, limit)
}
