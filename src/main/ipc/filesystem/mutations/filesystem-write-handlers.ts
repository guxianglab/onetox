import { ipcMain, shell } from 'electron'
import type { IpcHandleRegistrar } from '../../lazy-ipc-handle-group'
import { lstat, writeFile } from 'node:fs/promises'
import { rm } from '../../../filesystem/asar-transparent-fs'
import type { SshMutationExpectation } from '../../../../shared/remote-runtime/ssh/ssh-types'
import { SshHostNotServedError } from '../../../providers/ssh-host-not-served-error'
import type { LocalFileAccess } from '../../../../shared/file-access/local-file-access'
import {
  resolveDesktopAuthorizedPath,
  resolveLocalWriteRequestPath
} from '../access/local-file-access-resolution'
import { isENOENT } from '../../../filesystem/local-file-io/filesystem-path-containment'
import { registerFilesystemMutationHandlers } from './filesystem-mutations'
import { registerAgentSessionAttachmentUploadHandlers } from '../../agent-attachments/agent-session-attachment-upload-ipc'
import type { FilesystemHandlerContext } from '../filesystem-handler-context'
import type {
  FileWriteDiskPrecondition,
  FileWriteResult
} from '../../../../shared/file-write/file-write-disk-precondition'
import { writeLocalTextFileWithDiskPrecondition } from '../../../filesystem/local-file-io/local-disk-write-precondition'
import { replaceLocalFileBytesIfUnchanged } from '../../../filesystem/local-file-io/local-disk-bytes-replace'
import type { FileBytesWritePrecondition } from '../../../../shared/file-write/file-bytes-write'
import { TRASH_DELETE_FAILED_MESSAGE } from '../../../../shared/file-access/trash-delete-failure'

export function registerFilesystemWriteHandlers(
  context: FilesystemHandlerContext,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  const { store } = context

  ipc.handle(
    'fs:writeFile',
    async (
      _event,
      args: {
        filePath: string
        content: string
        connectionId?: string
        access?: LocalFileAccess
        diskPrecondition?: FileWriteDiskPrecondition
      } & SshMutationExpectation
    ): Promise<FileWriteResult> => {
      if (args.connectionId) {
        throw new SshHostNotServedError(args.connectionId)
      }
      const filePath = await resolveLocalWriteRequestPath(args.filePath, args.access, store)
      try {
        const fileStats = await lstat(filePath)
        if (fileStats.isDirectory()) {
          throw new Error('Cannot write to a directory')
        }
      } catch (error) {
        if (!isENOENT(error)) {
          throw error
        }
      }
      return writeLocalTextFileWithDiskPrecondition(filePath, args.content, args.diskPrecondition)
    }
  )

  ipc.handle(
    'fs:writeFileBytes',
    async (
      _event,
      args: {
        filePath: string
        bytes: Uint8Array
        connectionId?: string
        access?: LocalFileAccess
        diskPrecondition: FileBytesWritePrecondition
      } & SshMutationExpectation
    ): Promise<FileWriteResult> => {
      if (args.connectionId) {
        throw new SshHostNotServedError(args.connectionId)
      }
      if (!(args.bytes instanceof Uint8Array)) {
        throw new Error('Missing file content')
      }
      const filePath = await resolveLocalWriteRequestPath(args.filePath, args.access, store)
      return replaceLocalFileBytesIfUnchanged(
        filePath,
        (tempPath) => writeFile(tempPath, args.bytes),
        args.diskPrecondition ?? {}
      )
    }
  )

  ipc.handle(
    'fs:deletePath',
    async (
      _event,
      args: {
        targetPath: string
        connectionId?: string
        recursive?: boolean
        permanent?: boolean
      } & SshMutationExpectation
    ): Promise<void> => {
      if (args.connectionId) {
        throw new SshHostNotServedError(args.connectionId)
      }
      // Delete the symlink entry, not a realpath target that may be outside allowed roots.
      const targetPath = await resolveDesktopAuthorizedPath(args.targetPath, store, {
        preserveSymlink: true
      })
      if (args.permanent === true) {
        await rm(targetPath, { recursive: args.recursive === true, force: true })
        return
      }
      // Concurrent external deletion must leave UI deletion idempotent.
      try {
        await shell.trashItem(targetPath)
      } catch (error) {
        if (isENOENT(error)) {
          return
        }
        // Tagged so the renderer can offer permanent deletion (e.g. drive with Recycle Bin disabled).
        const reason = error instanceof Error ? error.message : String(error)
        throw new Error(`${TRASH_DELETE_FAILED_MESSAGE}: ${reason}`)
      }
    }
  )

  registerFilesystemMutationHandlers(store, ipc)
  registerAgentSessionAttachmentUploadHandlers(ipc)
}
