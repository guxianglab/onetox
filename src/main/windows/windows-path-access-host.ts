import { parseRoutableExecutionHostId } from '../../shared/execution-host/execution-host'
import {
  windowsPathAccess,
  type WindowsPathAccess
} from '../../shared/file-access/windows-path-access'

export async function resolveWindowsPathAccess(
  ownerHostId: unknown,
  platform: NodeJS.Platform = process.platform
): Promise<WindowsPathAccess | null> {
  if (typeof ownerHostId !== 'string') {
    return null
  }
  return windowsPathAccess(ownerHostId, { platform, wslDistroForEnvironment: () => null })
}
