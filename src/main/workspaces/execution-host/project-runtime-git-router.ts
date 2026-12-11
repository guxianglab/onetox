/**
 * The store-backed router behind the former local-git-runtime-route.ts: a folder inside a local
 * project's repo or one of its worktrees ran Git where that project's runtime did. WSL project
 * runtimes are gone, so the table only ever resolves to the host's Git now.
 */
import { win32 } from 'node:path'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import {
  buildProjectRuntimeGitRoutes,
  type ProjectRuntimeGitRouterStore,
  type Route
} from './project-runtime-git-routes'

export type { ProjectRuntimeGitRouterStore }

/** The `.git` entry at or above a folder: a main checkout's directory or a worktree's link file. */
export type DotGitReader = (folder: string) => { root: string; gitdir: string | null } | null

export type ProjectRuntimeGitRouterFs = {
  readDotGit: DotGitReader
  /** The real folder behind a symlink, junction or `subst` drive; null when it can't be read. */
  realpath: (folder: string) => string | null
  /** Kept for call-shape compatibility; no guest mount roots exist anymore. */
  automountRoots: () => readonly string[]
}

/** The distro a local folder's project ran Git in, or undefined for the host's Git. */
export type LocalGitRuntimeRouter = ((cwd: string) => string | undefined) & {
  /** True for a known folder of a pre-rollout repo, whose host Git is by design. */
  isLegacyGitFolder?: (cwd: string) => boolean
}

export type ProjectRuntimeGitRouter = LocalGitRuntimeRouter & {
  /** Drops the table and every traced folder; the next lookup rebuilds from the store. */
  invalidate: () => void
  /** The distros the projects' Git runs in. */
  distros: () => string[]
}

export function createProjectRuntimeGitRouter(
  store: ProjectRuntimeGitRouterStore,
  fs: ProjectRuntimeGitRouterFs = {
    readDotGit: readNearestDotGit,
    realpath: readRealpath,
    automountRoots: () => []
  }
): ProjectRuntimeGitRouter {
  let routes: Route[] | null = null
  // Bumped by each write, so a miss rebuilds the table at most once per write.
  let generation = 0
  let rebuiltForGeneration = -1
  // Each folder is traced once per write; the walk stats the disk, on the main thread.
  const traced = new Map<string, string | undefined>()
  const table = (): Route[] => (routes ??= buildProjectRuntimeGitRoutes(store))
  const lookup = (folder: string): Route | undefined =>
    table().find(
      ({ root }) => folder === root || folder.startsWith(root.endsWith('/') ? root : `${root}/`)
    )
  const trace = (cwd: string): string | undefined => {
    const found = fs.readDotGit(cwd)
    if (!found) {
      return undefined
    }
    if (found.gitdir !== null) {
      // A worktree created a moment ago has no metadata yet: follow its link to its repo.
      const repos = linkedRepoPaths(found.root, found.gitdir)
      return repos
        .map((repo) => lookup(normalizeRuntimePathForComparison(repo)))
        .find((route) => route !== undefined)?.wslDistro
    }
    const target = found.root
    const known = lookup(normalizeRuntimePathForComparison(target))
    if (known) {
      return known.wslDistro
    }
    // A symlink, junction or `subst` drive can name a WSL project's checkout under another path.
    const real = fs.realpath(target)
    return real ? lookup(normalizeRuntimePathForComparison(real))?.wslDistro : undefined
  }
  const route = (cwd: string): string | undefined => {
    const folder = normalizeRuntimePathForComparison(cwd)
    let known = lookup(folder)
    if (!known && rebuiltForGeneration !== generation) {
      // A miss rebuilds once, in case a write reached the store without a change event.
      rebuiltForGeneration = generation
      routes = null
      known = lookup(folder)
    }
    if (known) {
      return known.wslDistro
    }
    if (!traced.has(folder)) {
      traced.set(folder, trace(cwd))
    }
    return traced.get(folder)
  }
  const invalidate = (): void => {
    routes = null
    traced.clear()
    generation += 1
  }
  return Object.assign(route, {
    // Table only: a folder it can't place is not known to be a pre-rollout repo's.
    isLegacyGitFolder: (cwd: string) =>
      lookup(normalizeRuntimePathForComparison(cwd))?.legacy === true,
    invalidate,
    distros: () => [...new Set(table().flatMap(({ wslDistro }) => (wslDistro ? [wslDistro] : [])))]
  })
}

/**
 * The main checkouts a linked worktree's `gitdir` may point into, most likely first. Windows Git
 * wrote a drive path; guest-written POSIX-style links name no drive folder (and no guests exist).
 */
function linkedRepoPaths(root: string, gitdir: string): string[] {
  const windowsForms = /^[\\/]/.test(gitdir) ? [] : [win32.resolve(root, gitdir)]
  return windowsForms.flatMap((form) => {
    const match = /^(.*)[\\/]worktrees[\\/][^\\/]+[\\/]?$/.exec(form)
    const commonDir = match ? win32.resolve(match[1]) : null
    return commonDir && win32.basename(commonDir).toLowerCase() === '.git'
      ? [win32.dirname(commonDir)]
      : []
  })
}

// Deep enough for any checkout, bounded so a cwd on a dead mapped drive stats only so far.
const MAX_WALK_DEPTH = 16

/** Windows paths only: the router routes drive-path folders. */
function readNearestDotGit(folder: string): { root: string; gitdir: string | null } | null {
  let current = folder
  for (let depth = 0; depth < MAX_WALK_DEPTH; depth += 1) {
    const entry = win32.join(current, '.git')
    try {
      if (statSync(entry).isDirectory()) {
        return { root: current, gitdir: null }
      }
      const link = /^gitdir:\s*(.+)$/m.exec(readFileSync(entry, 'utf8'))
      return { root: current, gitdir: link ? link[1].trim() : null }
    } catch {
      // No `.git` here; keep walking up.
    }
    const parent = win32.dirname(current)
    if (parent === current) {
      return null
    }
    current = parent
  }
  return null
}

function readRealpath(folder: string): string | null {
  try {
    return realpathSync.native(folder)
  } catch {
    return null
  }
}

/** No project runtime routes Git to a guest anymore, so nothing is installed; kept for the startup call site. */
export function installProjectRuntimeGitRouter(
  _store: ProjectRuntimeGitRouterStore & {
    onStateWritten: (listener: (dirtyDomains: readonly string[] | undefined) => void) => () => void
  }
): void {}
