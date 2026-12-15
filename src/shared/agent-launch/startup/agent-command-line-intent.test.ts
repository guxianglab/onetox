import { describe, expect, it } from 'vitest'
import {
  getAgentLaunchCommandToken,
  getAgentLaunchExecutableName
} from './agent-command-line-intent'

describe('PowerShell call operator in launch intent (#62791)', () => {
  it('recognizes the agent behind a PowerShell call operator', () => {
    const command = `& "C:\\Program Files\\Anthropic\\claude.exe" --model fast`
    expect(getAgentLaunchCommandToken(command)).toBe('C:\\Program Files\\Anthropic\\claude.exe')
    expect(getAgentLaunchExecutableName(command)).toBe('claude')
  })
})
