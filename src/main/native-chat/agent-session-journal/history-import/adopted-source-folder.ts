import { join } from 'node:path'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../../../shared/file-access/cross-platform-path'
import { adoptedDirectoryProbes } from './adopted-directory-probe'

/** The folder a conversation recorded in `cwd` resumes in under this workspace: the workspace
 *  itself, the sub-folder it was saved in (Session History lists those under the workspace too),
 *  or null for another folder. */
export async function adoptedSourceFolder(
  workspaceCwd: string,
  recordedCwd: string,
  signal?: AbortSignal
): Promise<string | null> {
  const cwd = recordedCwd.trim()
  if (
    normalizeRuntimePathForComparison(cwd) ===
    normalizeRuntimePathForComparison(workspaceCwd.trim())
  ) {
    return workspaceCwd
  }
  // Agents record a resolved folder; a dot segment could name one outside the workspace.
  const nested = !cwd.split(/[\\/]/).some((segment) => segment === '.' || segment === '..')
  // A sub-folder is spelled from the workspace path, the one every other path on this host uses.
  const inside = nested ? relativePathInsideRoot(workspaceCwd.trim(), cwd) : null
  if (inside) {
    return join(workspaceCwd, inside)
  }
  const relative = await adoptedDirectoryProbes.relate(workspaceCwd, cwd, signal)
  if (relative && nested) {
    return join(workspaceCwd, relative)
  }
  return relative === '' ? workspaceCwd : null
}
