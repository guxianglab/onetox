import { expect, it } from 'vitest'
import { buildAgentResumeStartupPlan } from './tui-agent-resume-startup'
import { localAgentHostPlatform } from './agent-launch-runtime'

function resumeIn(spawnShell: string, cwd: string) {
  return buildAgentResumeStartupPlan({
    agent: 'opencode',
    providerSession: { key: 'session_id', id: 's-1', cwd },
    cmdOverrides: {},
    platform: 'win32',
    agentHostPlatform: localAgentHostPlatform('win32', spawnShell),
    shell: 'posix'
  })
}

it('gives a bash pane no verdict, since bash may be Git Bash', () => {
  for (const shell of ['bash.exe', 'bash', 'C:\\Program Files\\Git\\bin\\bash.exe']) {
    expect(localAgentHostPlatform('win32', shell)).toBeNull()
    expect(resumeIn(shell, 'C:\\repo')!.launchCommand).toContain("'--session' 's-1'")
  }
})
