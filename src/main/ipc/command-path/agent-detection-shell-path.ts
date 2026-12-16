import {
  hydrateShellPath,
  mergePathSegments
} from '../../startup/shell-environment/hydrate-shell-path'
import { mergePersistedWindowsPathAsync } from '../../pty/environment/windows-environment-path'

export async function hydrateShellPathForAgentDetection(
  force: boolean | 'if-idle' = false
): Promise<void> {
  // Daemon/SSH PATH may omit agents available in the user's shell.
  const hydration = await hydrateShellPath(force ? { force } : undefined)
  if (hydration.ok) {
    mergePathSegments(hydration.segments)
  }
}

/**
 * Merges the PATH a new terminal starts with into process.env: the registry PATH on Windows,
 * where the PowerShell profile probe cannot see later installs, and the login-shell PATH elsewhere.
 */
export async function refreshAgentCommandSearchPath(force: boolean | 'if-idle'): Promise<void> {
  return process.platform !== 'win32'
    ? hydrateShellPathForAgentDetection(force)
    : mergePersistedWindowsPathAsync(process.env, { forceRefresh: force === true })
}
