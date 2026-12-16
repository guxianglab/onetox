import { stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { isWslUncPath } from '../../../shared/file-access/wsl-paths'
import { normalizeWindowsTranscriptPath } from '../../../shared/file-access/unc-paths'

export function isGuestAbsoluteLinuxPath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) {
    return false
  }
  // Forward-slash-normalized Windows drives are not WSL guest paths.
  if (/^\/[A-Za-z]:(\/|$)/.test(path)) {
    return false
  }
  return isAbsolute(path)
}

export function needsWslHostTranslation(
  path: string,
  platform: NodeJS.Platform = process.platform
): boolean {
  return platform === 'win32' && isGuestAbsoluteLinuxPath(path.trim())
}

export function needsWslHostResolution(
  path: string,
  platform: NodeJS.Platform = process.platform
): boolean {
  const normalized = normalizeWindowsTranscriptPath(path, platform)
  return (
    needsWslHostTranslation(normalized, platform) ||
    (platform === 'win32' && isWslUncPath(normalized))
  )
}

export type HostReadableTranscriptPathDeps = {
  platform?: NodeJS.Platform
  pathExists?: (path: string) => Promise<boolean>
  signal?: AbortSignal
  /** Retained callers still pass a distro for removed WSL targets; nothing resolves it any more. */
  wslDistro?: string
}

// Probe asynchronously: an unreachable path can stall the main thread.
async function pathExistsAsync(path: string, signal?: AbortSignal): Promise<boolean> {
  signal?.throwIfAborted()
  return stat(path).then(
    () => true,
    () => false
  )
}

/** Classify before probing: Win32 resolves /home on the current drive and may find a local look-alike. */
export async function toHostReadableTranscriptPath(
  transcriptPath: string,
  deps: HostReadableTranscriptPathDeps = {}
): Promise<string | null> {
  const platform = deps.platform ?? process.platform
  const path = normalizeWindowsTranscriptPath(transcriptPath, platform)
  if (!path) {
    return null
  }
  deps.signal?.throwIfAborted()
  const pathExists =
    deps.pathExists ?? ((candidate: string) => pathExistsAsync(candidate, deps.signal))
  return (await pathExists(path)) ? path : null
}
