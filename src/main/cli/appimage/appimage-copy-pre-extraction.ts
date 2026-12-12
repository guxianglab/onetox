// Prepare daemon copies in the background so a disappearing FUSE mount cannot sever them.
import { existsSync } from 'node:fs'
import { lstat, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'
import {
  isAppImageExtractionComplete,
  resolveAppImageCacheRootPath,
  resolveAppImageExtractedRoot,
  runAppImageExtract,
  stageAppImageExtractedRoot,
  type AppImageExtractRunner
} from './appimage-extracted-root'
import { pruneAppImageExtractedRoots } from './appimage-extraction-pruning'
import { leaseAppImageGenerationForCurrentProcess } from './appimage-generation-lease'
import { withAppImageRegistrationLock } from './appimage-registration-lock'
import { probeAppImageCache } from './appimage-serve-preparation'

/** How long a daemon launch waits for this launch's copy before falling back to the mount. */
export const APPIMAGE_COPY_DAEMON_WAIT_MS = 8_000
// Why `nice` alone: without an explicit I/O class, Linux derives a best-effort I/O priority from it.
const NICE_PROGRAM_PATHS = ['/usr/bin/nice', '/bin/nice'] as const
// electron-updater keeps a custom AppImage name unless it carries a version (AppImageUpdater.doInstall).
const VERSIONED_NAME = /\d+\.\d+\.\d+/
const GENERATION_EXECUTABLE_NAME = 'orca-ide'

export type AppImageCopyPreExtractionOptions = {
  /** The running AppImage; defaults to this process's validated one. */
  appImagePath?: string
  cacheRootPath?: string
  runExtract?: AppImageExtractRunner
  probeCache?: (cacheRootPath: string, appImagePath: string) => Promise<string | null>
  log?: (line: string) => void
}

let currentCopy: Promise<boolean> | null = null

const runAppImageExtractInBackground: AppImageExtractRunner = (appImagePath, cwd, timeoutMs) =>
  runAppImageExtract(appImagePath, cwd, timeoutMs, NICE_PROGRAM_PATHS.find(existsSync))

/** At launch: unpack this AppImage's copy when there is none yet. Null when nothing needs doing. */
export function startAppImageCopyPreExtraction(
  options: AppImageCopyPreExtractionOptions = {}
): Promise<boolean> | null {
  const appImagePath = options.appImagePath ?? resolveAppImageRuntimeIdentity()?.appImagePath
  if (!appImagePath || currentCopy) {
    return currentCopy
  }
  const root = resolveAppImageExtractedRoot({ ...options, appImagePath })
  if (!root) {
    return null
  }
  if (isAppImageExtractionComplete(root)) {
    void pruneIdleGenerations(root.rootPath, { ...options, appImagePath })
    return null
  }
  currentCopy = preExtract({ ...options, appImagePath }, 'this AppImage')
  // A daemon waiting on the copy must not also wait for pruning.
  void currentCopy.then(async (ready) => {
    if (ready) {
      await pruneIdleGenerations(root.rootPath, { ...options, appImagePath })
    }
  })
  return currentCopy
}

/** True when this launch's copy finished within `timeoutMs`; false at once when none is running. */
export async function waitForAppImageCopyPreExtraction(
  timeoutMs = APPIMAGE_COPY_DAEMON_WAIT_MS
): Promise<boolean> {
  if (!currentCopy) {
    return false
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs)
    timer.unref?.()
  })
  try {
    return await Promise.race([currentCopy, timedOut])
  } finally {
    clearTimeout(timer)
  }
}

/** At `update-downloaded`: unpack the downloaded AppImage into the copy its install will run from. */
export async function preExtractDownloadedAppImageUpdate(
  downloadedFile: unknown,
  /** Whether a path is electron-updater's own verified download; injected to keep Electron out. */
  isUpdateDownload: (filePath: string) => Promise<boolean>,
  options: AppImageCopyPreExtractionOptions = {}
): Promise<boolean> {
  const appImagePath = options.appImagePath ?? resolveAppImageRuntimeIdentity()?.appImagePath
  if (!appImagePath || typeof downloadedFile !== 'string' || !isAbsolute(downloadedFile)) {
    return false
  }
  const log = options.log ?? ((line: string) => console.log(line))
  try {
    // Extraction executes the file; accept only electron-updater's verified download.
    const download = await lstat(downloadedFile)
    if (!download.isFile() || !(await isUpdateDownload(downloadedFile))) {
      return false
    }
    const installedAppImagePath = predictInstalledAppImagePath(appImagePath, downloadedFile)
    // Why: the updater's `mv` keeps the file identity that keys the copy only within one filesystem.
    if (download.dev !== (await stat(dirname(installedAppImagePath))).dev) {
      log('[appimage-copy] Not unpacking the update: it installs onto another filesystem')
      return false
    }
    return await preExtract(
      { ...options, appImagePath: downloadedFile, installedAppImagePath },
      `the update ${basename(downloadedFile)}`
    )
  } catch (error) {
    log(`[appimage-copy] Not unpacking the update: ${describe(error)}`)
    return false
  }
}

export function predictInstalledAppImagePath(appImagePath: string, downloadedFile: string): string {
  const currentName = basename(appImagePath)
  return basename(downloadedFile) === currentName || !VERSIONED_NAME.test(currentName)
    ? appImagePath
    : join(dirname(appImagePath), basename(downloadedFile))
}

async function preExtract(
  options: AppImageCopyPreExtractionOptions & {
    appImagePath: string
    installedAppImagePath?: string
  },
  subject: string
): Promise<boolean> {
  const log = options.log ?? ((line: string) => console.log(line))
  const cacheRootPath = resolveAppImageCacheRootPath(options)
  try {
    const refusal = await (options.probeCache ?? probeAppImageCache)(
      cacheRootPath,
      options.appImagePath
    )
    if (refusal) {
      log(`[appimage-copy] Not unpacking ${subject}: ${refusal}`)
      return false
    }
    const startedAt = Date.now()
    log(`[appimage-copy] Unpacking ${subject} in the background into ${cacheRootPath}`)
    const root = await withAppImageRegistrationLock(cacheRootPath, () =>
      stageAppImageExtractedRoot({
        ...options,
        runExtract: options.runExtract ?? runAppImageExtractInBackground
      })
    )
    if (!root) {
      log(`[appimage-copy] Could not unpack ${subject}; terminal daemons keep the mount fallback`)
      return false
    }
    if (options.installedAppImagePath) {
      // This window's lease protects the unused update copy from pruning until installation.
      await leaseAppImageGenerationForCurrentProcess({
        execPath: join(root.rootPath, GENERATION_EXECUTABLE_NAME)
      })
    }
    log(`[appimage-copy] Unpacked ${subject} in ${Math.round((Date.now() - startedAt) / 1000)}s`)
    return true
  } catch (error) {
    log(`[appimage-copy] Could not unpack ${subject}: ${describe(error)}`)
    return false
  }
}

/** Without this, a desktop that never registers the CLI keeps every release's copy it unpacked. */
async function pruneIdleGenerations(
  keepRootPath: string,
  options: AppImageCopyPreExtractionOptions & { appImagePath: string }
): Promise<void> {
  const log = options.log ?? ((line: string) => console.log(line))
  try {
    await withAppImageRegistrationLock(resolveAppImageCacheRootPath(options), () =>
      pruneAppImageExtractedRoots(keepRootPath)
    )
  } catch (error) {
    log(`[appimage-copy] Could not prune older AppImage copies: ${describe(error)}`)
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// Lifted from the deleted updater module: the AppImage launch chain still needs the runtime identity check. (was updater/linux-package/appimage-runtime-identity.ts)
import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readSync,
  realpathSync,
  statSync,
  type Stats
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

const APPIMAGE_HEADER_LENGTH = 11
const ORCA_PACKAGE_MARKER_MAX_BYTES = 1_024
const PACKAGE_TYPE_MARKER_MAX_BYTES = 32

export type AppImageRuntimeIdentity = {
  appImagePath: string
}

export type AppImageRuntimeIdentityInput = {
  platform?: NodeJS.Platform
  environment?: NodeJS.ProcessEnv
  execPath?: unknown
  resourcesPath?: unknown
}

function isAbsolutePath(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !value.includes('\0') && isAbsolute(value)
}

function readExact(fd: number, length: number): Buffer | null {
  const bytes = Buffer.alloc(length)
  let offset = 0
  while (offset < length) {
    const count = readSync(fd, bytes, offset, length - offset, offset)
    if (count === 0) {
      return null
    }
    offset += count
  }
  return bytes
}

function inspectRegularFile<T>(
  filePath: string,
  inspect: (fd: number, stats: Stats) => T
): T | null {
  let fd: number | undefined
  try {
    fd = openSync(filePath, constants.O_RDONLY | constants.O_NONBLOCK)
    const stats = fstatSync(fd)
    return stats.isFile() ? inspect(fd, stats) : null
  } catch {
    return null
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {
        // Advisory cleanup must not override the verified inspection result.
      }
    }
  }
}

function hasAppImageHeader(appImagePath: string): boolean {
  return (
    inspectRegularFile(appImagePath, (fd, stats) => {
      const header = readExact(fd, APPIMAGE_HEADER_LENGTH)
      return (
        (stats.mode & 0o111) !== 0 &&
        header?.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46])) === true &&
        header.subarray(8, 11).equals(Buffer.from([0x41, 0x49, 0x02]))
      )
    }) === true
  )
}

function isInside(rootPath: string, candidatePath: string): boolean {
  const candidateRelative = relative(rootPath, candidatePath)
  return (
    candidateRelative.length > 0 &&
    candidateRelative !== '..' &&
    !candidateRelative.startsWith(`..${sep}`) &&
    !isAbsolute(candidateRelative)
  )
}

function isExecutablePayloadFile(runtimeRoot: string, filePath: string): boolean {
  try {
    const canonicalPath = realpathSync(filePath)
    const stats = statSync(canonicalPath)
    return stats.isFile() && (stats.mode & 0o111) !== 0 && isInside(runtimeRoot, canonicalPath)
  } catch {
    return false
  }
}

function readPayloadMarker(
  runtimeRoot: string,
  markerPath: string,
  maxBytes: number
): string | null {
  try {
    const canonicalPath = realpathSync(markerPath)
    if (!isInside(runtimeRoot, canonicalPath)) {
      return null
    }
    return inspectRegularFile(canonicalPath, (fd, stats) =>
      stats.size === 0 || stats.size > maxBytes
        ? null
        : (readExact(fd, stats.size)?.toString('utf8') ?? null)
    )
  } catch {
    return null
  }
}

function hasAppImagePackageEvidence(runtimeRoot: string, resourcesPath: string): boolean {
  const packageType = readPayloadMarker(
    runtimeRoot,
    join(resourcesPath, 'package-type'),
    PACKAGE_TYPE_MARKER_MAX_BYTES
  )
  if (packageType === 'AppImage') {
    return true
  }

  const content = readPayloadMarker(
    runtimeRoot,
    join(resourcesPath, 'app.asar.unpacked', 'out', 'package.json'),
    ORCA_PACKAGE_MARKER_MAX_BYTES
  )
  try {
    const marker: unknown = JSON.parse(content ?? '')
    return (
      typeof marker === 'object' &&
      marker !== null &&
      'name' in marker &&
      marker.name === 'orca-compiled-output' &&
      'type' in marker &&
      marker.type === 'commonjs'
    )
  } catch {
    return false
  }
}

export function hasAppImagePathEnvironment(environment: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(environment.APPIMAGE)
}

export function resolveAppImageRuntimeIdentity(
  input: AppImageRuntimeIdentityInput = {}
): AppImageRuntimeIdentity | null {
  if ((input.platform ?? process.platform) !== 'linux') {
    return null
  }

  const environment = input.environment ?? process.env
  const appImagePath = environment.APPIMAGE
  const appDirPath = environment.APPDIR
  const execPath = input.execPath ?? process.execPath
  const resourcesPath = input.resourcesPath ?? process.resourcesPath
  if (
    !isAbsolutePath(appImagePath) ||
    !isAbsolutePath(appDirPath) ||
    !isAbsolutePath(execPath) ||
    !isAbsolutePath(resourcesPath)
  ) {
    return null
  }

  const runtimeRoot = resolve(appDirPath)
  if (
    resolve(dirname(execPath)) !== runtimeRoot ||
    resolve(resourcesPath) !== resolve(join(runtimeRoot, 'resources')) ||
    !hasAppImageHeader(appImagePath)
  ) {
    return null
  }

  try {
    const realRuntimeRoot = realpathSync(runtimeRoot)
    if (
      realpathSync(resourcesPath) !== join(realRuntimeRoot, 'resources') ||
      !isExecutablePayloadFile(realRuntimeRoot, execPath) ||
      !isExecutablePayloadFile(realRuntimeRoot, join(runtimeRoot, 'AppRun')) ||
      !hasAppImagePackageEvidence(realRuntimeRoot, resourcesPath)
    ) {
      return null
    }
  } catch {
    return null
  }

  return { appImagePath }
}
