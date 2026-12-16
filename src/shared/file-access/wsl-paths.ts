/**
 * Stored-record tolerance surface for retired WSL hosts. Records written while WSL runtimes
 * existed still name `\\wsl.localhost` paths and carry `wslDistro` fields; these helpers keep
 * those paths readable (checkpoint restores, transcript admission, git metadata keys) without
 * deriving any runtime from them. `\\wsl.localhost` paths themselves are ordinary UNC folders.
 */
export type WslUncPathInfo = {
  distro: string
  linuxPath: string
}

const SLASH_CHAR_CODE = '/'.charCodeAt(0)
const BACKSLASH_CHAR_CODE = '\\'.charCodeAt(0)

function isPathSeparatorCharCode(charCode: number): boolean {
  return charCode === SLASH_CHAR_CODE || charCode === BACKSLASH_CHAR_CODE
}

function startsWithTwoPathSeparators(path: string): boolean {
  return isPathSeparatorCharCode(path.charCodeAt(0)) && isPathSeparatorCharCode(path.charCodeAt(1))
}

export function parseWslUncPath(path: string): WslUncPathInfo | null {
  // Skip normalization/regex for non-UNC paths on the FS-event hot path.
  if (!startsWithTwoPathSeparators(path)) {
    return null
  }
  const normalized = path.includes('\\') ? path.replace(/\\/g, '/') : path
  const match = normalized.match(/^\/\/(wsl\.localhost|wsl\$)\/([^/]+)(\/.*)?$/i)
  if (!match) {
    return null
  }

  return {
    distro: match[2],
    linuxPath: match[3] ? fromWindowsWslNameChars(match[3]) : '/'
  }
}

const WINDOWS_WSL_NAME_CHAR_STAND_INS = /[\uF05C\uF03A\uF02A\uF03F\uF022\uF03C\uF03E\uF07C]/g

/** Inverse of toWindowsWslNameChars, so a Linux path survives the trip through its Windows form. */
function fromWindowsWslNameChars(windowsTail: string): string {
  return windowsTail.replace(WINDOWS_WSL_NAME_CHAR_STAND_INS, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0xf000)
  )
}

export function isWslUncPath(path: string): boolean {
  return parseWslUncPath(path) !== null
}

/** Translate UNC and drive paths before passing hook/setup paths to WSL bash; leave POSIX paths unchanged. */
export function toLinuxPath(windowsPath: string): string {
  // A literal //wsl$/x on POSIX is an ordinary directory and must survive unchanged.
  const info = process.platform === 'win32' ? parseWslUncPath(windowsPath) : null
  if (info) {
    return info.linuxPath
  }

  return windowsDrivePathToLinux(windowsPath) ?? windowsPath
}

/** `C:\x` → `/mnt/c/x`; null for any other path. Reads no `process`, so sandboxed renderers can call it. */
function windowsDrivePathToLinux(windowsPath: string): string | null {
  const driveMatch = windowsPath.match(/^([A-Za-z]):[/\\](.*)$/)
  if (!driveMatch) {
    return null
  }
  const driveLetter = driveMatch[1].toLowerCase()
  const rest = fromWindowsWslNameChars(driveMatch[2].replace(/\\/g, '/'))
  return `/mnt/${driveLetter}/${rest}`
}

/** Convert an absolute Linux path in a known WSL distro to its Windows form. */
export function toWindowsWslPath(linuxPath: string, distro: string): string {
  return toWindowsWslDrivePath(linuxPath) ?? toWindowsWslUncPath(linuxPath, distro)
}

/** Keep a Linux path addressable through its distro, including drvfs mounts. */
export function toWindowsWslUncPath(linuxPath: string, distro: string): string {
  return `\\\\wsl.localhost\\${distro}${linuxPath === '/' ? '\\' : toWindowsWslNameChars(linuxPath).replace(/\//g, '\\')}`
}

/**
 * WSL shows Linux name characters a Windows path cannot hold as U+F000 plus the character, on 9p
 * and drvfs alike. Without this, the file `a\b` would become the nested path `a` then `b`.
 */
function toWindowsWslNameChars(linuxPath: string): string {
  return linuxPath.replace(/[\\:*?"<>|]/g, (char) =>
    String.fromCharCode(0xf000 + char.charCodeAt(0))
  )
}

// Fold share aliases, distro and drvfs drive tails; ordinary Linux paths remain case-sensitive.
export function foldWslUncPathCaseInsensitiveParts(path: string): string | null {
  const parsed = parseWslUncPath(path)
  if (!parsed) {
    return null
  }
  // Only lowercase /mnt is drvfs; /MNT stays case-sensitive.
  const linuxPath = /^\/mnt\/[a-zA-Z](?:\/|$)/.test(parsed.linuxPath)
    ? parsed.linuxPath.toLowerCase()
    : parsed.linuxPath
  return `//wsl.localhost/${parsed.distro.toLowerCase()}${linuxPath === '/' ? '' : linuxPath}`
}

/** Drvfs bytes belong to a Windows drive regardless of which distro mounted it. */
export function toWindowsWslDrivePath(linuxPath: string): string | null {
  // Dot excludes line terminators, preventing stray CR/output lines from becoming drive paths.
  const match = linuxPath.match(/^\/mnt\/([a-z])(\/.*)?$/)
  if (!match) {
    return null
  }
  const tail = toWindowsWslNameChars(match[2] ?? '').replace(/\//g, '\\')
  return `${match[1].toUpperCase()}:${tail || '\\'}`
}
