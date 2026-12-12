import { describe, expect, it } from 'vitest'
import { agentCliManualUpdate } from '../../shared/agent-launch/installation/agent-cli-update'
import { agentCliUpdateDefinition } from './agent-cli-update-agents'

// A host plan whose command is a bare URL reaches clients as a page to open, not a terminal command.
describe('manual updates clients read from host plans', () => {
  function manual(agent: 'dsh', installed: string, realPath: string) {
    const plan = agentCliUpdateDefinition(agent).plan(installed, realPath)
    if (plan.runnable) {
      throw new Error('expected a manual plan')
    }
    return agentCliManualUpdate({
      agent,
      installedVersion: installed,
      latestVersion: '99.0.0',
      command: plan.command,
      runnable: false
    })
  }

  const DSH_PAGE = { url: 'https://deepseek-harness.github.io/deepseek-harness/' }

  it.each([
    ['/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/dsh', DSH_PAGE],
    ['C:\\Program Files\\DeepSeek Harness\\Resources\\runtime\\cli\\dsh.exe', DSH_PAGE],
    [
      '/usr/local/lib/node_modules/@deepseek-ai/dsh/bin/dsh',
      { command: 'npm install -g @deepseek-ai/dsh@latest' }
    ]
  ])('dsh at %s', (realPath, expected) => {
    expect(manual('dsh', '0.2.2-rc.1', realPath)).toEqual(expected)
  })
})
