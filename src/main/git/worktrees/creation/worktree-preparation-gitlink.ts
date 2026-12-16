import { lstat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { waitForPromiseWithSignal } from '../../../../shared/concurrency/abort-signal-reason'
import { stripWin32LongPathPrefix } from '../../../../shared/file-access/windows-path-access'
import { toHostFilesystemPath } from '../../../filesystem/host-tree-removal'

/** Git refuses to remove a checkout without its gitlink; restore one naming its verified admin dir. */
export async function restoreMissingGitlink(
  checkoutPath: string,
  gitDir: string,
  signal: AbortSignal
): Promise<void> {
  const checkout = toHostFilesystemPath(checkoutPath)
  // Git's removal follows a symlinked checkout path and would empty its target.
  if (!(await waitForPromiseWithSignal(lstat(checkout), signal)).isDirectory()) {
    throw new Error('The prepared checkout is not a directory.')
  }
  const adminDir = stripWin32LongPathPrefix(gitDir)
  await waitForPromiseWithSignal(
    writeFile(join(checkout, '.git'), `gitdir: ${adminDir}\n`, { flag: 'wx' }),
    signal
  )
}
