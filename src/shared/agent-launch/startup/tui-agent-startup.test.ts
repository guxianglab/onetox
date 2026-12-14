import { describe, expect, it } from 'vitest'
import { buildAgentDraftLaunchPlan, buildAgentStartupPlan } from './tui-agent-startup'
import { buildAgentResumeStartupPlan } from './tui-agent-resume-startup'
import { tokenizeStartupCommand, type AgentStartupShell } from './tui-agent-startup-shell'
import {
  buildStartupCommandSubmission,
  hasControlByte
} from '../../shell/launch/startup-command-submission'
import type { TuiAgent } from '../catalog/tui-agent'
import { TUI_AGENT_CONFIG } from '../catalog/tui-agent-config'

describe('PowerShell typographic single quotes (#57253)', () => {
  it('reads a doubled typographic quote inside a single-quoted literal as one', () => {
    const parsed = tokenizeStartupCommand(
      "'Bob\u2019\u2019s \u2018\u2018x\u201A\u201A\u201B\u201B'",
      'powershell'
    )
    expect(parsed.ok && parsed.tokens).toEqual(['Bob\u2019s \u2018x\u201A\u201B'])
  })
})

describe('Windows PTY startup-command control-byte handling', () => {
  const allAgents = Object.keys(TUI_AGENT_CONFIG).filter((key): key is TuiAgent =>
    Object.hasOwn(TUI_AGENT_CONFIG, key)
  )

  it.each([
    'first line\nsecond line',
    'first line\r\nsecond line',
    'first line\rsecond line',
    'fix bug\x03continue',
    'fix bug\x1b[201~continue',
    'fix bug\x15continue',
    'fix bug\x08\x7fcontinue'
  ])('keeps raw C0/DEL bytes out of cmd and PowerShell launchCommand: %j', (prompt) => {
    for (const shell of ['cmd', 'powershell'] as const) {
      for (const agent of allAgents) {
        const plan = buildAgentStartupPlan({
          agent,
          prompt,
          cmdOverrides: {},
          platform: 'win32',
          shell
        })
        expect(plan, `expected startup plan for ${agent} (${shell})`).not.toBeNull()
        expect(
          hasControlByte(plan!.launchCommand),
          `${agent} (${shell}) launchCommand must not contain raw C0/DEL bytes`
        ).toBe(false)

        const draftPlan = buildAgentDraftLaunchPlan({
          agent,
          draft: prompt,
          cmdOverrides: {},
          platform: 'win32',
          shell
        })
        if (draftPlan) {
          expect(
            hasControlByte(draftPlan.launchCommand),
            `${agent} (${shell}) draft launchCommand must not contain raw C0/DEL bytes`
          ).toBe(false)
        }
      }
    }
  })

  it('strips embedded bracketed-paste end markers inside bracketed paste submissions', () => {
    const submitted = buildStartupCommandSubmission("claude '--' 'a\x1b[201~\nb'", {
      bracketedPasteSafe: true
    })
    expect(submitted.startsWith('\x1b[200~')).toBe(true)
    expect(submitted.endsWith('\x1b[201~\r')).toBe(true)
    const inner = submitted.slice('\x1b[200~'.length, -'\x1b[201~\r'.length)
    expect(inner).not.toContain('\x1b[201~')
  })
})

describe('quoted executable override head (#62791)', () => {
  const quoted = '"C:\\Program Files\\Vendor\\agent.exe" --model fast'
  const launch = (shell: AgentStartupShell, override: string, agent: TuiAgent = 'opencode') =>
    buildAgentStartupPlan({
      agent,
      prompt: '',
      allowEmptyPromptLaunch: true,
      cmdOverrides: { [agent]: override },
      platform: shell === 'posix' ? 'darwin' : 'win32',
      shell
    })

  it('runs a quoted PowerShell head through the call operator and keeps the record shell-neutral', () => {
    for (const override of [quoted, "'C:\\Program Files\\Vendor\\agent.exe' --model fast"]) {
      const plan = launch('powershell', override)
      expect(plan?.launchCommand).toBe(`& ${override}`)
      expect(plan?.launchConfig.agentCommand).toBe(override)
    }
    const resume = (shell: AgentStartupShell) =>
      buildAgentResumeStartupPlan({
        agent: 'opencode',
        providerSession: { key: 'session_id', id: 'abc' },
        cmdOverrides: {},
        platform: 'win32',
        shell,
        agentCommand: launch('powershell', quoted)!.launchConfig.agentCommand
      })!
    expect(resume('powershell').launchCommand).toMatch(/^& "C:\\Program Files/)
    expect(resume('powershell').launchConfig.agentCommand).toBe(quoted)
    expect(resume('cmd').launchCommand).toMatch(/^"C:\\Program Files/)
  })

  it('adds the call operator only for an explicit PowerShell shell', () => {
    const plan = buildAgentStartupPlan({
      agent: 'opencode',
      prompt: '',
      allowEmptyPromptLaunch: true,
      cmdOverrides: { opencode: quoted },
      platform: 'win32'
    })
    expect(plan?.launchCommand).toBe(quoted)
    expect(
      buildAgentStartupPlan({
        agent: 'opencode',
        prompt: '',
        allowEmptyPromptLaunch: true,
        cmdOverrides: { opencode: quoted },
        platform: 'win32',
        shell: 'powershell'
      })?.launchCommand
    ).toMatch(/^& "C:\\Program Files/)
  })

  it('leaves explicit call operators, bare heads, cmd and POSIX shells unchanged', () => {
    for (const [shell, override] of [
      ['powershell', `& ${quoted}`],
      ['powershell', 'C:\\Tools\\agent.exe --model fast'],
      ['cmd', quoted],
      ['posix', "'/opt/Vendor App/agent' --model fast"]
    ] as const) {
      expect(launch(shell, override)?.launchCommand).toBe(override)
    }
  })
})
