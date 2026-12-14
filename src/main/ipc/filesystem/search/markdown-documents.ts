import { spawnBundledRipgrep } from '../../../ripgrep/bundled-ripgrep-spawn'
import { stopBundledRipgrep } from '../../../ripgrep/bundled-ripgrep-stop'
import {
  collectMarkdownDocuments,
  MARKDOWN_DOCUMENT_LISTING_ARGS
} from '../../../../shared/file-listing/node-markdown-document-listing'
import { isRipgrepSpawnCwdUsable } from '../../../../shared/ripgrep/ripgrep-process-availability'
import type { MarkdownDocument } from '../../../../shared/file-listing/file-document'

export async function listMarkdownDocuments(
  rootPath: string,
  options: { signal?: AbortSignal } = {}
): Promise<MarkdownDocument[]> {
  options.signal?.throwIfAborted()
  try {
    const child = spawnBundledRipgrep(MARKDOWN_DOCUMENT_LISTING_ARGS, {
      cwd: rootPath,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    return await collectMarkdownDocuments(child, rootPath, false, options.signal, {
      allowPartialListing: true,
      stopProcess: () => stopBundledRipgrep(child, false)
    })
  } catch (error) {
    // Why: a missing root has no documents, however rg reported it (spawn ENOENT, exit 2, or a mid-walk delete).
    if (!(await isRipgrepSpawnCwdUsable(rootPath))) {
      return []
    }
    throw error
  }
}
