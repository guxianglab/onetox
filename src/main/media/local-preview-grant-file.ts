import type { Store } from '../persistence/loading-store/store'
import { filePreviewForPath, isDocumentPreview } from '../../shared/file-preview/file-preview-kind'
import { resolveLocalFileRequestPath } from '../ipc/filesystem/access/local-file-access-resolution'
import { openLocalRegularFile } from '../filesystem/local-file-io/local-regular-file-read'
import type { LocalPreviewTarget, PreviewGrant } from './preview-grant-registry'

/**
 * Opens a local grant's file for a lazy read. A document grant ends once its link points at another
 * kind of file.
 */
export function openLocalPreviewGrantFile(
  grant: Pick<PreviewGrant, 'preview' | 'mimeType'>,
  target: LocalPreviewTarget,
  store: Store
): ReturnType<typeof openLocalRegularFile> {
  return (async () => {
    const filePath = await resolveLocalFileRequestPath(target.filePath, target.access, store)
    if (
      isDocumentPreview(grant.preview) &&
      filePreviewForPath(filePath)?.mimeType !== grant.mimeType
    ) {
      throw new Error('Preview is no longer available')
    }
    return openLocalRegularFile(filePath)
  })()
}
