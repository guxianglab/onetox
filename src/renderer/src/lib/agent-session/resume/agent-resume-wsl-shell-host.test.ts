import { describe, expect, it, vi } from 'vitest'
import { resolveAgentResumeLaunchTarget } from './agent-resume-launch-target'
import {
  resolveLocalWindowsTerminalRuntimeOptions,
  resolveLocalWindowsTerminalShellOverrideForTab
} from '../../../../../shared/shell/launch/local-windows-terminal-runtime'
import { resolveWindowsShellStartupFamily } from '../../../../../shared/shell/launch/windows-terminal-shell'
import type { ProjectExecutionRuntimeResolution } from '../../../../../shared/execution-host/project-execution-runtime'

const WINDOWS_HOST: ProjectExecutionRuntimeResolution = {
  status: 'resolved',
  runtime: {
    kind: 'windows-host',
    hostPlatform: 'win32',
    projectId: 'p',
    reason: 'project-override',
    cacheKey: 'p'
  }
}

vi.mock('@/lib/workspace/creation/new-workspace', () => ({ CLIENT_PLATFORM: 'win32' }))
vi.mock('@/runtime/hosts/capabilities/local-git-bash-availability', () => ({
  readLocalGitBashAvailability: () => true
}))

describe('quoting a resume for the shell a host runtime actually spawns', () => {
  function shellFor(shell: { tab?: string; setting?: string }) {
    return resolveAgentResumeLaunchTarget({
      projectRuntime: WINDOWS_HOST,
      connectionId: null,
      executionHostId: 'local',
      worktreePath: 'C:\\repo',
      terminalWindowsShell: shell.setting,
      tabShellOverride: shell.tab
    }).shell
  }

  it("quotes a saved wsl.exe tab for the setting's Windows shell, else PowerShell", () => {
    expect(shellFor({ tab: 'wsl.exe', setting: 'powershell.exe' })).toBe('powershell')
    expect(shellFor({ tab: 'wsl.exe', setting: 'git-bash' })).toBe('posix')
    expect(shellFor({ tab: 'wsl.exe', setting: 'cmd.exe' })).toBe('cmd')
    expect(shellFor({ tab: 'wsl.exe', setting: 'wsl.exe' })).toBe('powershell')
    expect(shellFor({ setting: 'wsl.exe' })).toBe('powershell')
  })

  it('keeps a host shell the tab or setting names', () => {
    expect(shellFor({ tab: 'powershell.exe', setting: 'wsl.exe' })).toBe('powershell')
    expect(shellFor({ tab: 'git-bash' })).toBe('posix')
  })
})

describe('a Windows-host resume quotes for the shell its pane spawns', () => {
  const settings = ['powershell.exe', 'cmd.exe', 'git-bash', 'wsl.exe']

  function resumeShell(tab: string | undefined, setting: string) {
    return resolveAgentResumeLaunchTarget({
      projectRuntime: WINDOWS_HOST,
      connectionId: null,
      executionHostId: 'local',
      worktreePath: 'C:\\repo',
      terminalWindowsShell: setting,
      tabShellOverride: tab
    }).shell
  }

  it('matches the spawn of a restored wsl.exe tab', () => {
    for (const setting of settings) {
      const spawned = resolveLocalWindowsTerminalRuntimeOptions({
        requestedShellOverride: 'wsl.exe',
        settings: { terminalWindowsShell: setting, terminalWindowsWslDistro: null },
        projectRuntime: WINDOWS_HOST
      }).shellOverride
      expect(spawned).not.toBe('wsl.exe')
      expect(resolveWindowsShellStartupFamily(spawned)).toBe(resumeShell('wsl.exe', setting))
    }
  })

  it('matches the shell a new resume tab is created with', () => {
    for (const setting of settings) {
      const created = resolveLocalWindowsTerminalShellOverrideForTab({
        explicitShellOverride: undefined,
        defaultWindowsShell: setting,
        isWslWorktree: false,
        projectRuntime: WINDOWS_HOST
      })
      expect(resolveWindowsShellStartupFamily(created)).toBe(resumeShell(undefined, setting))
    }
  })
})
