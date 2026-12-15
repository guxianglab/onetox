import { resolveCallerLocalPath } from '../../shared/file-access/caller-local-path'

/** A file path flag the caller typed, resolved against its cwd. */
export function resolveCallerFilePath(path: string, cwd: string): string {
  return resolveCallerLocalPath(path, cwd, null)
}
