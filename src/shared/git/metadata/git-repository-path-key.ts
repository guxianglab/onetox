import { posix, win32 } from 'node:path'

/** Preserve POSIX bytes; comparison keys must never become filesystem paths. */
export function gitRepositoryPathKey(value: string): string {
  return /^[a-z]:[\\/]/i.test(value) || value.startsWith('\\\\')
    ? win32.normalize(value).toLowerCase()
    : posix.normalize(value)
}
