import { lstat } from 'node:fs/promises'
import { isPathAbsentError } from '../../../filesystem/local-file-io/filesystem-path-containment'

export function isSafeCleanupPath(path: string): boolean {
  if (/^[\\/]{2}[?.][\\/]/.test(path)) {
    return false
  }
  // A bare drive root like `C:` has no folder to prove gone and deletes would have no bound.
  return !/^[A-Za-z]:(?![\\/])/.test(path)
}

/** Whether the path exists: a permission or I/O error is `unknown`. */
export async function presence(path: string): Promise<'present' | 'missing' | 'unknown'> {
  return lstat(path).then(
    () => 'present' as const,
    (error: unknown) => (isPathAbsentError(error) ? 'missing' : 'unknown')
  )
}
