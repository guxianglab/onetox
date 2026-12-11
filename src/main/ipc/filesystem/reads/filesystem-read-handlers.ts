import { classifyFilesystemDirectoryEntries } from '../../../filesystem/local-file-io/filesystem-symlink-directory-entries'
import { findSymlinkBelowRoot } from '../../../filesystem/local-file-io/filesystem-symlink-ancestor'
import { markdownDocumentsFromRelativePaths } from '../../../../shared/file-listing/markdown-document-paths'
import {
  capturePathExistence,
  validatePathExistenceBatch,
  type PathExistenceResult
} from '../../../../shared/file-access/path-existence-batch'
import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../../lazy-ipc-handle-group'
import { readdir } from 'node:fs/promises'
import { statWithoutArchiveLock } from '../../../filesystem/asar-transparent-fs'
import type { DirEntry } from '../../../../shared/file-listing/directory-entry'
import type { PathStat } from '../../../../shared/file-access/path-stat'
import type { MarkdownDocument } from '../../../../shared/file-listing/file-document'
import { sortDirEntries } from '../../../../shared/file-listing/file-name-sort'
import { SshHostNotServedError } from '../../../providers/ssh-host-not-served-error'
import { resolveRegisteredWorktreePath } from '../../worktrees/removal/registered-worktree-roots-cache'
import type { LocalFileAccess } from '../../../../shared/file-access/local-file-access'
import type { ConvertedImageDestination } from '../../../../shared/native-chat/input/composer/agent-inline-image-types'
import {
  resolveDesktopAuthorizedPath,
  resolveLocalFileRequestPath,
  resolveLocalListRequestPath
} from '../access/local-file-access-resolution'
import { isPathAbsentError } from '../../../filesystem/local-file-io/filesystem-path-containment'
import { listMarkdownDocuments } from '../search/markdown-documents'
import { getLocalGitOptionsForRegisteredWorktree } from '../../worktrees/local-worktree-runtime-options'
import { explainRefusedReadDir } from './refused-read-dir-error'
import { registerFilesystemChunkReadHandler } from './filesystem-chunk-read-handler'
import type { FilesystemHandlerContext } from '../filesystem-handler-context'
import { grantRemoteFilePreview, readLocalFilePreview } from '../../../media/media-preview-protocol'
import { readPreviewGrantRange } from '../../../media/preview-grant-range-read'
import { parseRemoteFilePreviewAddress } from '../../../../shared/file-preview/remote-file-preview-address'
import { getAgentSessionAttachmentStore } from '../../../native-chat/agent-session-attachments/agent-session-attachment-store-registry'
import {
  readLocalFileContent,
  readLocalLogSnapshot,
  type LocalFileContent
} from '../../../filesystem/local-file-io/filesystem-file-content-inspection'

export function registerFilesystemReadHandlers(
  context: FilesystemHandlerContext,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  registerFilesystemChunkReadHandler(context, ipc)
  const { store } = context

  ipc.handle(
    'fs:readDir',
    async (
      _event,
      args: {
        dirPath: string
        connectionId?: string
        followSymlinks?: boolean
        access?: LocalFileAccess
      }
    ): Promise<DirEntry[]> => {
      try {
        if (args.connectionId) {
          throw new SshHostNotServedError(args.connectionId)
        }
        const dirPath = await resolveLocalListRequestPath(args.dirPath, args.access, store)
        const entries = await readdir(dirPath, { withFileTypes: true })
        const mapped = await classifyFilesystemDirectoryEntries(
          args.dirPath,
          entries,
          args.followSymlinks ?? store.getSettings().followSymlinkedDirectories ?? false,
          (path) => resolveLocalListRequestPath(path, args.access, store)
        )
        return sortDirEntries(mapped)
      } catch (error: unknown) {
        throw await explainRefusedReadDir(error, args, store)
      }
    }
  )

  ipc.handle(
    'fs:readFile',
    async (
      event,
      args: {
        filePath: string
        connectionId?: string
        includeLocalLogMetadata?: boolean
        access?: LocalFileAccess
        /** A user act (open, expand, Retry); may start a stopped WSL distro. */
        wakeWslDistro?: boolean
        /** A viewer that reads images and PDFs by URL; other readers keep their base64. */
        rangePreview?: boolean
      }
    ): Promise<LocalFileContent> => {
      if (args.connectionId) {
        throw new SshHostNotServedError(args.connectionId)
      }
      if (args.access?.kind === 'chat-image') {
        // A tool image's bytes may still be landing in the store; resolving would miss them.
        await getAgentSessionAttachmentStore()?.whenWritten(args.filePath)
      }
      const filePath = await resolveLocalFileRequestPath(args.filePath, args.access, store)
      const media = await readLocalFilePreview(event, args, store, {
        documents: args.rangePreview === true
      })
      if (media) {
        return media
      }
      return args.includeLocalLogMetadata === true
        ? readLocalLogSnapshot(filePath)
        : readLocalFileContent(filePath, {
            imageBySignature: args.access?.kind === 'chat-image'
          })
    }
  )

  ipc.handle(
    'fs:readPreviewRange',
    (event, args: { url: string; offset: number; length: number }) =>
      readPreviewGrantRange(event.sender, String(args?.url), args?.offset, args?.length)
  )

  ipc.handle('fs:grantRuntimeFilePreview', (event, args: unknown) => {
    const remote = parseRemoteFilePreviewAddress(args)
    if (!remote) {
      throw new Error('Invalid preview path')
    }
    return grantRemoteFilePreview(event, remote, store)
  })

  ipc.handle(
    'fs:listMarkdownDocuments',
    async (
      _event,
      args: { rootPath: string; connectionId?: string }
    ): Promise<MarkdownDocument[]> => {
      if (args.connectionId) {
        throw new SshHostNotServedError(args.connectionId)
      }
      const isFolderRoot = store
        .getFolderWorkspaces?.()
        .some((workspace) => workspace.folderPath === args.rootPath)
      const rootPath = isFolderRoot
        ? await resolveDesktopAuthorizedPath(args.rootPath, store)
        : await resolveRegisteredWorktreePath(args.rootPath, store)
      const documents = await listMarkdownDocuments(
        rootPath,
        getLocalGitOptionsForRegisteredWorktree(store, args.rootPath, rootPath)
      )
      return rootPath === args.rootPath
        ? documents
        : markdownDocumentsFromRelativePaths(
            args.rootPath,
            documents.map((document) => document.relativePath)
          )
    }
  )

  ipc.handle(
    'fs:stat',
    async (
      _event,
      args: {
        filePath: string
        connectionId?: string
        access?: LocalFileAccess
      }
    ): Promise<PathStat> => {
      if (args.connectionId) {
        throw new SshHostNotServedError(args.connectionId)
      }
      const filePath = await resolveLocalFileRequestPath(args.filePath, args.access, store)
      const stats = await statWithoutArchiveLock(filePath)
      return {
        size: stats.size,
        isDirectory: stats.isDirectory(),
        mtime: stats.mtimeMs,
        mode: stats.mode & 0o777
      }
    }
  )

  // A HEIC/TIFF attachment the renderer converted; main accepts only JPEG bytes under the agent cap.
  ipc.handle(
    'fs:saveConvertedImage',
    async (
      _event,
      args: { name: string; bytes: Uint8Array; destination: ConvertedImageDestination }
    ) => {
      const { saveConvertedAgentImage } =
        await import('../../../native-chat/image-conversion/converted-agent-image-save')
      return saveConvertedAgentImage(args)
    }
  )
  ipc.handle('fs:discardConvertedImages', async (_event, paths: unknown) => {
    const { discardConvertedAgentImages } =
      await import('../../../native-chat/image-conversion/converted-agent-image-save')
    return discardConvertedAgentImages(paths)
  })

  ipc.handle(
    'fs:findSymlinkBelowRoot',
    (
      _event,
      args: { rootPath: string; path: string; which: 'first' | 'deepest' }
    ): Promise<string | null> => {
      // Why the root: the walk only lstats the segments of a path lexically below it, never lists or reads.
      return (async () => {
        await resolveDesktopAuthorizedPath(args.rootPath, store)
        return findSymlinkBelowRoot(
          args.rootPath,
          args.path,
          args.which === 'first' ? 'first' : 'deepest'
        )
      })()
    }
  )

  ipc.handle(
    'fs:pathsExist',
    async (
      _event,
      args: { filePaths: string[]; connectionId?: string }
    ): Promise<PathExistenceResult[]> => {
      validatePathExistenceBatch(args.filePaths)
      if (args.connectionId) {
        throw new SshHostNotServedError(args.connectionId)
      }
      return Promise.all(
        args.filePaths.map((filePath) =>
          capturePathExistence(async () => {
            try {
              await statWithoutArchiveLock(await resolveDesktopAuthorizedPath(filePath, store))
              return true
            } catch (error) {
              if (isPathAbsentError(error)) {
                return false
              }
              throw error
            }
          })
        )
      )
    }
  )

  ipc.handle(
    'fs:pathExists',
    async (
      _event,
      args: { filePath: string; connectionId?: string; access?: LocalFileAccess }
    ): Promise<boolean> => {
      try {
        if (args.connectionId) {
          throw new SshHostNotServedError(args.connectionId)
        }
        await statWithoutArchiveLock(
          await resolveLocalFileRequestPath(args.filePath, args.access, store)
        )
        return true
      } catch (error) {
        if (isPathAbsentError(error)) {
          return false
        }
        throw error
      }
    }
  )
}
