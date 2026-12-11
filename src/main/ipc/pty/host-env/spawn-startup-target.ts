import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import type { LocalWindowsTerminalRuntimeOptions } from '../../../../shared/shell/launch/local-windows-terminal-runtime'
import type { ProjectExecutionRuntimeResolution } from '../../../../shared/execution-host/project-execution-runtime'
import type { StartupCwdFallback } from '../../../../shared/shell/launch/startup-cwd-fallback'
import {
  resolveTerminalStartupCwd,
  type TerminalStartupCwdMissingDirFallback
} from '../../../../shared/shell/launch/terminal-startup-cwd'
import type { TerminalWorkspaceLaunchScope } from '../../../runtime/orchestration/terminal-authority/structured-sessions/runtime-legacy-worker-terminal-recovery-types'
import type { CodexAccountSelectionTarget } from '../../../../shared/agent-accounts/codex/codex-selection-lane'
import {
  resolvePlainTerminalWorkspace,
  resolvePlainTerminalProjectRuntime,
  type LaunchScopeRuntimeStore
} from '../../../workspaces/execution-host/local-project-runtime-resolution'
import { resolveLocalPtyOptions } from '../../../workspaces/execution-host/local-project-runtime-pty-options'
import type { PtySpawnResult } from '../../../providers/pty/spawn-result'
import { msysDrivePathToWindows } from '../../../../shared/file-access/cross-platform-path'
import {
  isWindowsGitBashShell,
  resolveAvailableWindowsTerminalShell
} from '../../../../shared/shell/launch/windows-terminal-shell'
import { isGitBashAvailableAsync } from '../../../pty/shell-startup/git-bash'
import { getCodexSelectionTargetForPty } from './codex-home'
import { probeLocalStartupCwdDirectory } from './startup-cwd-directory-exists'

// Window runtime comes from the renderer; host runtime comes from persistence.
export type PtySpawnProjectRuntimeSource =
  | { kind: 'sent'; projectRuntime: ProjectExecutionRuntimeResolution | undefined }
  | {
      kind: 'store'
      store: LaunchScopeRuntimeStore | undefined
      workspace?: TerminalWorkspaceLaunchScope
      connectionId?: string | null
      tabId?: string
    }

export type PtySpawnStartupTarget = {
  cwd: string | undefined
  /** Already proven to exist by the cwd probe. */
  prevalidatedCwd?: string
  startupCwdFallback?: StartupCwdFallback
  correctStartupCwd?: string
  /** The cwd before any fallback; a reattach keeps it as the saved start folder. */
  requestedCwd: string | undefined
  terminalRuntimeOptions: LocalWindowsTerminalRuntimeOptions
  expectedWslDistro: string | null
  codexSelectionTarget: CodexAccountSelectionTarget
  /** Resolved once for local Windows Git Bash spawns so later spawn steps reuse it. */
  gitBashAvailable?: boolean
}

type PtySpawnStartupArgs = {
  worktreeId: string | undefined
  cwd: string | undefined
  sessionId: string | undefined
  connectionId?: string | null
  shellOverride: string | undefined
  /** The PTY an agent launch's command was quoted for. */
  plannedPty?: LocalWindowsTerminalRuntimeOptions
  projectRuntimeSource: PtySpawnProjectRuntimeSource
  /** A known live pane never uses the cwd, so it skips the existence probe. */
  preAdopted: boolean
  getSettings: (() => Parameters<typeof resolveLocalPtyOptions>[0]) | undefined
  resolveStartupCwd: (
    worktreeId: string | undefined,
    cwd: string | undefined,
    missingDirFallback?: TerminalStartupCwdMissingDirFallback
  ) => string | undefined
}

export async function resolvePtySpawnStartupTarget(
  args: PtySpawnStartupArgs
): Promise<PtySpawnStartupTarget> {
  const source = args.projectRuntimeSource
  // A live pane and a quoted launch already own their runtime; only a fresh plain start derives it.
  const workspace =
    source.kind === 'store'
      ? args.preAdopted || args.plannedPty
        ? source.workspace
        : resolvePlainTerminalWorkspace(
            source.store,
            args.worktreeId && physicalWorkspaceOf(args.worktreeId),
            source.connectionId,
            source.workspace
          )
      : undefined
  const startupArgs = workspace
    ? {
        ...args,
        resolveStartupCwd: (
          _id: string | undefined,
          cwd: string | undefined,
          fallback?: TerminalStartupCwdMissingDirFallback
        ) => resolveTerminalStartupCwd(workspace.path, cwd, fallback)
      }
    : args
  const isRemoteConnection = Boolean(
    args.connectionId ?? (source.kind === 'store' ? source.connectionId : undefined)
  )
  const rawTerminalRuntimeOptions = args.plannedPty
    ? args.plannedPty
    : resolveLocalPtyOptions(
        args.getSettings?.(),
        args.preAdopted
          ? undefined
          : source.kind === 'sent'
            ? source.projectRuntime
            : resolvePlainTerminalProjectRuntime(
                source.store,
                args.worktreeId && physicalWorkspaceOf(args.worktreeId),
                workspace,
                source.tabId,
                source.connectionId
              ),
        args.shellOverride,
        { deferGitBashFallback: true }
      )
  const startup = args.preAdopted
    ? { cwd: args.cwd }
    : await resolveStartupCwdWithFallback(startupArgs)
  const rawShellOverride = rawTerminalRuntimeOptions.shellOverride
  const codexSelectionTarget = getCodexSelectionTargetForPty(rawShellOverride, startup.cwd, null)
  // Check Git Bash only for local Windows host shells.
  const gitBashAvailable =
    process.platform === 'win32' && !isRemoteConnection && isWindowsGitBashShell(rawShellOverride)
      ? await isGitBashAvailableAsync()
      : undefined
  const resolvedShellOverride =
    resolveAvailableWindowsTerminalShell(rawShellOverride, gitBashAvailable) ?? rawShellOverride
  const terminalRuntimeOptions =
    resolvedShellOverride === rawShellOverride
      ? rawTerminalRuntimeOptions
      : { ...rawTerminalRuntimeOptions, shellOverride: resolvedShellOverride }
  return {
    ...startup,
    requestedCwd: startup.startupCwdFallback
      ? startupArgs.resolveStartupCwd(args.worktreeId, args.cwd)
      : startup.cwd,
    terminalRuntimeOptions,
    expectedWslDistro: null,
    ...(gitBashAvailable === undefined ? {} : { gitBashAvailable }),
    codexSelectionTarget
  }
}

/** Reported only for a process proven started at the request's cwd, never for an attach. */
export function startupCwdFallbackOutcome(
  fallback: StartupCwdFallback | undefined,
  result: Pick<PtySpawnResult, 'startupCwdSource' | 'isReattach'>
): StartupCwdFallback | undefined {
  return fallback && result.startupCwdSource === 'request' && result.isReattach !== true
    ? fallback
    : undefined
}

async function resolveStartupCwdWithFallback({
  worktreeId,
  resolveStartupCwd,
  ...args
}: PtySpawnStartupArgs): Promise<
  Pick<PtySpawnStartupTarget, 'cwd' | 'startupCwdFallback' | 'correctStartupCwd'>
> {
  let didFallbackToWorkspaceRootCwd = false
  let missingCwdProvenAbsent = false
  const probedDirectories = new Map<string, boolean | null>()
  let unprobedDirectory: string | undefined
  const missingDirFallback = (
    onFallbackToWorkspaceRoot?: () => void
  ): TerminalStartupCwdMissingDirFallback => ({
    directoryExists: (path) => {
      const probePath = process.platform === 'win32' ? msysDrivePathToWindows(path) : path
      const verdict = probedDirectories.get(probePath)
      if (verdict === undefined) {
        unprobedDirectory ??= probePath
      }
      missingCwdProvenAbsent ||= verdict === false
      return verdict === true
    },
    onFallbackToWorkspaceRoot
  })
  // Replay synchronous resolution, asynchronously probing each requested folder until no unknown directory remains.
  for (;;) {
    unprobedDirectory = undefined
    resolveStartupCwd(worktreeId, args.cwd, missingDirFallback())
    if (unprobedDirectory === undefined) {
      break
    }
    probedDirectories.set(unprobedDirectory, await probeLocalStartupCwdDirectory(unprobedDirectory))
  }
  const cwd = resolveStartupCwd(
    worktreeId,
    args.cwd,
    missingDirFallback(() => {
      didFallbackToWorkspaceRootCwd = true
    })
  )
  return {
    cwd,
    correctStartupCwd: didFallbackToWorkspaceRootCwd && missingCwdProvenAbsent ? cwd : undefined,
    startupCwdFallback: didFallbackToWorkspaceRootCwd && cwd ? { kind: 'worktree', cwd } : undefined
  }
}
