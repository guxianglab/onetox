import { normalizeRuntimePathForComparison } from '../../../../shared/file-access/cross-platform-path'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { CodexAccountSelectionTarget, CodexPaneHomeRoute } from './types'
import { isWslTerminalSpawn } from './wsl-terminal-spawn'

export function shouldSkipCodexHomeEnvForWindowsShell(
  shellPath: string | undefined,
  cwd: string | undefined
): boolean {
  return isWslTerminalSpawn(shellPath, cwd)
}

export function shouldStripInheritedOrcaCodexHome(args: {
  target: CodexAccountSelectionTarget
  selectedCodexHomePath: string | null
  skipCodexHomeEnv: boolean
  settings: GlobalSettings | undefined
}): boolean {
  return (
    args.target.runtime === 'host' && args.selectedCodexHomePath === null && !args.skipCodexHomeEnv
  )
}

export const CODEX_HOME_ENV_KEYS = ['CODEX_HOME', 'ORCA_CODEX_HOME'] as const

export function stripInheritedOrcaCodexHomeOverride(baseEnv: Record<string, string>): void {
  for (const key of getLocalOrcaCodexHomeEnvKeysToDelete(baseEnv)) {
    delete baseEnv[key]
  }
}

export function getLocalOrcaCodexHomeEnvKeysToDelete(env: Record<string, string>): string[] {
  const inheritedOrcaOverride = env.ORCA_CODEX_HOME ?? process.env.ORCA_CODEX_HOME
  const inheritedCodexHome = env.CODEX_HOME ?? process.env.CODEX_HOME
  const keysToDelete = ['ORCA_CODEX_HOME']
  if (inheritedOrcaOverride && inheritedCodexHome === inheritedOrcaOverride) {
    keysToDelete.push('CODEX_HOME')
  }
  return keysToDelete
}

export function getCodexSelectionTargetForPty(
  _shellPath: string | undefined,
  _cwd: string | undefined,
  _wslDistro?: string | null
): CodexAccountSelectionTarget {
  return { runtime: 'host' }
}

export function getCompatibleSelectedCodexHomePath(
  _target: CodexAccountSelectionTarget,
  _selectedCodexHomePath: string | null
): string | null {
  return null
}

export const MANAGED_CODEX_AUTH_UNAVAILABLE_MESSAGE =
  'The selected Codex account credentials are temporarily unavailable. Try opening the terminal again.'
export const CODEX_RESUME_AUTH_UNAVAILABLE_MESSAGE =
  'The Codex account credentials for this session are temporarily unavailable. Try opening the terminal again.'

export async function resolveCodexHomeAfterManagedAuthReadiness(args: {
  selectedCodexHomePath: string | null
  getSettings: () => GlobalSettings | undefined
  requiredCodexHomePath?: string
  target: CodexAccountSelectionTarget
}): Promise<string | null> {
  return args.selectedCodexHomePath
}

export function codexHomeSelectionsEqual(left: string | null, right: string | null): boolean {
  if (left === right) {
    return true
  }
  if (!left || !right) {
    return false
  }
  return normalizeRuntimePathForComparison(left) === normalizeRuntimePathForComparison(right)
}

export function codexHomePathsEqual(left: string | null, right: string): boolean {
  return codexHomeSelectionsEqual(left, right)
}

export function recordCodexPaneAccountForSpawn(_args: {
  id: string
  codexHomePath: string | null
  reattached?: boolean
  reattachedHomeRoute?: CodexPaneHomeRoute | null
  launchEnv?: NodeJS.ProcessEnv
  startedAt?: Date
  startedSequence?: number
  target?: CodexAccountSelectionTarget
  settings?: GlobalSettings
  connectionId?: string | null
}): void {
  // Codex managed accounts are retired in enterprise builds.
}

export function snapshotCodexPaneHomeRoutes(
  _ptyIds: Iterable<string>
): Map<string, CodexPaneHomeRoute | null> {
  return new Map()
}

export function codexReattachedHomeRouteField(
  _routes: ReadonlyMap<string, CodexPaneHomeRoute | null>,
  _ptyId: string,
  _reattached: boolean | undefined
): { reattachedHomeRoute?: CodexPaneHomeRoute | null } {
  return {}
}
