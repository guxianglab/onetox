const SLASH_CHAR_CODE = '/'.charCodeAt(0)
const BACKSLASH_CHAR_CODE = '\\'.charCodeAt(0)

function isPathSeparatorCharCode(charCode: number): boolean {
  return charCode === SLASH_CHAR_CODE || charCode === BACKSLASH_CHAR_CODE
}

function startsWithTwoPathSeparators(path: string): boolean {
  return isPathSeparatorCharCode(path.charCodeAt(0)) && isPathSeparatorCharCode(path.charCodeAt(1))
}

/** Queue dead-share subdirectories by host. Local disks need no lane because they do not block comparably. */
export function uncRouteKey(cwd: string): string | null {
  // Windows git lists UNC worktrees as //host/share; on POSIX //x is a local path.
  if (
    !startsWithTwoPathSeparators(cwd) ||
    (process.platform !== 'win32' && !cwd.startsWith('\\\\'))
  ) {
    return null
  }
  const server = cwd.slice(2).split(/[\\/]/, 1)[0]
  return `unc:${server.toLowerCase()}`
}

/** Normalize Windows hook transcript paths so `/C:/...` and `\\?\UNC\wsl...` / `\\.\UNC\wsl...` hit the normal gates. */
export function normalizeWindowsTranscriptPath(
  path: string,
  platform: NodeJS.Platform = process.platform
): string {
  const trimmed = path.trim()
  if (platform !== 'win32' || !trimmed) {
    return trimmed
  }
  if (/^\/[A-Za-z]:(\/|$)/.test(trimmed)) {
    return trimmed.slice(1)
  }
  if (/^[\\/]{2}[?.][\\/]UNC[\\/](wsl\.localhost|wsl\$)[\\/]/i.test(trimmed)) {
    return `\\\\${trimmed.slice('\\\\?\\UNC\\'.length)}`
  }
  return trimmed
}
