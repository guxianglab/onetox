// COMPAT(wsl-bridge): removed when WSL runs as an orcad host.
import type { ProjectExecutionRuntimeResolution } from '../../../../../shared/execution-host/project-execution-runtime'
import type { SkillDiscoveryTarget } from '../../../../../shared/skills/discovery/skills'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { resolveWindowsShellStartupFamily } from '../../../../../shared/shell/launch/windows-terminal-shell'

export type ProjectAgentSkillRuntime = {
  runtime: 'host'
  label: string
}

export function getProjectSkillDiscoveryTarget(
  projectRuntime: ProjectExecutionRuntimeResolution | undefined
): SkillDiscoveryTarget | undefined {
  return projectRuntime ? { projectRuntime } : undefined
}

export function getProjectAgentSkillRuntime(
  projectRuntime: ProjectExecutionRuntimeResolution | undefined,
  currentPlatform: NodeJS.Platform
): ProjectAgentSkillRuntime | undefined {
  if (!projectRuntime) {
    return undefined
  }

  return {
    runtime: 'host',
    label: currentPlatform === 'win32' ? 'Windows' : 'This device'
  }
}

export function getProjectAgentSkillTerminalShellOverride(
  currentPlatform: NodeJS.Platform,
  settings: Pick<GlobalSettings, 'terminalWindowsShell'> | null | undefined
): string | undefined {
  if (currentPlatform !== 'win32') {
    return undefined
  }
  // POSIX-family Windows shells (Git Bash) would mangle generated PowerShell/cmd skill wrappers.
  return resolveWindowsShellStartupFamily(settings?.terminalWindowsShell) === 'posix'
    ? 'powershell.exe'
    : undefined
}

export function getProjectSkillInstallDisabledReason(
  _projectRuntime: ProjectExecutionRuntimeResolution | undefined
): string | null {
  // Every local runtime resolves now; nothing blocks a skill install.
  return null
}
