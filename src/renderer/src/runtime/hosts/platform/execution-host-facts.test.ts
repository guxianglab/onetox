import { afterEach, describe, expect, it } from 'vitest'
import { buildAgentStartupPlan } from '../../../../../shared/agent-launch/startup/tui-agent-startup'
import { WINDOWS_GIT_BASH_SHELL } from '../../../../../shared/shell/launch/windows-terminal-shell'
import { setLocalRuntimeCapabilitiesForTests } from '../capabilities/local-runtime-capabilities'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { runtimeHostPlatform } from '@/components/terminal-pane/pty-transport/host-ownership/pty-owner-machine-platform'
import {
  resolveExecutionHostAgentStartupShell,
  resolveRepoExecutionHostPlatform
} from './execution-host-facts'

afterEach(() => {
  setLocalRuntimeCapabilitiesForTests(null)
})

describe('resolveExecutionHostAgentStartupShell with missing Git Bash', () => {
  it('resolves local and paired Windows hosts to PowerShell when Git Bash is unavailable', () => {
    setLocalRuntimeCapabilitiesForTests([], false)
    const localShell = resolveExecutionHostAgentStartupShell(
      { kind: 'known', platform: 'win32', hostKind: 'local' },
      WINDOWS_GIT_BASH_SHELL
    )
    expect(localShell).toBe('powershell')

    const plan = buildAgentStartupPlan({
      agent: 'opencode',
      prompt: "fix C:\\repo\\app's bug",
      cmdOverrides: {},
      platform: 'win32',
      shell: localShell
    })
    // PowerShell support retired with the trim: the prompt rides --prompt directly.
    expect(plan?.launchCommand).toBe("opencode --prompt 'fix C:\\repo\\app''s bug'")

    const remoteShell = resolveExecutionHostAgentStartupShell(
      {
        kind: 'known',
        platform: 'win32',
        hostKind: 'runtime',
        terminalWindowsShell: WINDOWS_GIT_BASH_SHELL,
        gitBashAvailable: false
      },
      WINDOWS_GIT_BASH_SHELL
    )
    expect(remoteShell).toBe('powershell')
  })

  it('keeps POSIX when Git Bash is available or unreported by an older paired host', () => {
    setLocalRuntimeCapabilitiesForTests([], true)
    expect(
      resolveExecutionHostAgentStartupShell(
        { kind: 'known', platform: 'win32', hostKind: 'local' },
        WINDOWS_GIT_BASH_SHELL
      )
    ).toBe('posix')
    expect(
      resolveExecutionHostAgentStartupShell(
        {
          kind: 'known',
          platform: 'win32',
          hostKind: 'runtime',
          terminalWindowsShell: WINDOWS_GIT_BASH_SHELL
        },
        'powershell.exe'
      )
    ).toBe('posix')
  })
})

describe('resolveRepoExecutionHostPlatform for a paired server', () => {
  const state = { sshConnectionStates: new Map(), sshStateByEnvironment: new Map() }

  it('still withholds the OS of a paired server that has not reported one', () => {
    const fact = resolveRepoExecutionHostPlatform(
      state,
      new Map(),
      { executionHostId: toRuntimeExecutionHostId('windows-pc'), path: 'C:\\project' },
      () => undefined
    )
    expect(fact).toMatchObject({ kind: 'withheld', recovery: 'reconnectServer' })
    expect(runtimeHostPlatform(new Map(), 'windows-pc')).toBeNull()
  })
})
