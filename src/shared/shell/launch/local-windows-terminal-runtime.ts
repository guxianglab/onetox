import type { ProjectExecutionRuntimeResolution } from '../../execution-host/project-execution-runtime'
import type { GlobalSettings } from '../../settings/global-settings-types'

type LocalWindowsTerminalRuntimeSettings =
  | Partial<Pick<GlobalSettings, 'terminalWindowsShell' | 'terminalWindowsWslDistro'>>
  | undefined

export type LocalWindowsTerminalRuntimeOptions = {
  shellOverride: string | undefined
  terminalWindowsWslDistro: string | null
}

export function isWslShellName(shellPath: string | undefined): boolean {
  const shellName = shellPath?.trim().replaceAll('\\', '/').split('/').pop()?.toLowerCase()
  return shellName === 'wsl.exe' || shellName === 'wsl'
}

/** What a Windows-host spawn falls back to when neither the tab nor the setting names a Windows shell. */
export const WINDOWS_HOST_LAST_RESORT_SHELL = 'powershell.exe'

/** A Windows-host runtime's shell: the tab's, else the setting's, skipping WSL choices it can't run. */
export function getHostShellForProjectRuntime(
  requestedShell: string | undefined,
  settingsShell: string | undefined
): string {
  for (const candidate of [requestedShell, settingsShell]) {
    if (candidate?.trim() && !isWslShellName(candidate)) {
      return candidate
    }
  }
  return WINDOWS_HOST_LAST_RESORT_SHELL
}

export function resolveLocalWindowsTerminalRuntimeOptions(args: {
  requestedShellOverride: string | undefined
  settings: LocalWindowsTerminalRuntimeSettings
  projectRuntime: ProjectExecutionRuntimeResolution | undefined
  /** OpenSSH login shell; outranks only the shipped `powershell.exe` default, as on the relay. */
  sshLoginShell?: string
}): LocalWindowsTerminalRuntimeOptions {
  const configuredShell = args.settings?.terminalWindowsShell
  const settingsShell =
    args.sshLoginShell && (!configuredShell || configuredShell === 'powershell.exe')
      ? args.sshLoginShell
      : configuredShell
  // Local panes run on the host; the retained field feeds the daemon spawn shape until it retires.
  const settingsWslDistro = null
  return {
    shellOverride: getHostShellForProjectRuntime(args.requestedShellOverride, settingsShell),
    terminalWindowsWslDistro: settingsWslDistro
  }
}

export function resolveLocalWindowsTerminalShellOverrideForTab(args: {
  explicitShellOverride: string | undefined
  defaultWindowsShell: string | undefined
  isWslWorktree: boolean
  projectRuntime: ProjectExecutionRuntimeResolution | undefined
}): string | undefined {
  if (args.projectRuntime) {
    return resolveLocalWindowsTerminalRuntimeOptions({
      requestedShellOverride: args.explicitShellOverride,
      settings: {
        terminalWindowsShell: args.defaultWindowsShell,
        terminalWindowsWslDistro: null
      },
      projectRuntime: args.projectRuntime
    }).shellOverride
  }

  if (args.explicitShellOverride !== undefined) {
    return args.explicitShellOverride
  }
  return args.defaultWindowsShell
}
