import { join } from 'node:path'

// Why `orca-ide` on Linux: GNOME OneTox ships /usr/bin/orca, so the CLI never claims that name.
export const LINUX_CLI_COMMAND_NAME = 'orca-ide'
// Why `onetox` on Windows: avoids colliding with an upstream Orca install's `orca` command on PATH.
export const WINDOWS_CLI_COMMAND_NAME = 'onetox'

// Keep path-only callers independent of cli-installer's Electron dependency.
export function getBundledLauncherPath(
  platform: NodeJS.Platform,
  resourcesPath: string
): string | null {
  if (platform === 'darwin') {
    return join(resourcesPath, 'bin', 'orca')
  }
  if (platform === 'linux') {
    return join(resourcesPath, 'bin', LINUX_CLI_COMMAND_NAME)
  }
  if (platform === 'win32') {
    return join(resourcesPath, 'bin', `${WINDOWS_CLI_COMMAND_NAME}.exe`)
  }
  return null
}
