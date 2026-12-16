import { resolve as resolvePath } from 'node:path'

/** A path a caller on this machine typed, resolved against its cwd as its shell would. */
export function resolveCallerLocalPath(inputPath: string, cwd: string): string {
  return resolvePath(cwd, inputPath)
}
