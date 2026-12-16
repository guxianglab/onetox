import { describe, expect, it } from 'vitest'
import { buildAgentStartupPlan } from '../../../../shared/agent-launch/startup/tui-agent-startup'
import { buildShellCommandFromArgv } from '../../../../shared/agent-launch/startup/tui-agent-startup-shell'
import {
  buildWindowsPowerShellSpawnAttempts,
  convertPowerShellStartupCommandToCmd,
  windowsAttemptStartupCommand
} from './shell-fallback-chain'

const resolveOptions = {
  platform: 'win32' as const,
  env: { SystemRoot: 'C:\\Windows', ComSpec: 'C:\\Windows\\System32\\cmd.exe' },
  isRealExecutable: () => true,
  listDirectory: () => [],
  readAppPaths: () => []
}

function attemptsFor(startupCommand: string) {
  return buildWindowsPowerShellSpawnAttempts({
    shellPath: 'powershell.exe',
    cwd: 'C:\\repo',
    defaultCwd: 'C:\\Users\\alice',
    startupCommand,
    resolveOptions
  })
}

describe('Windows PowerShell spawn chain startup command', () => {
  it('re-quotes an OneTox-built PowerShell launch line for the cmd.exe fallback only', () => {
    const plan = buildAgentStartupPlan({
      agent: 'opencode',
      prompt: `fix 100% of "it" & <x> | y ^ z 'q'`,
      cmdOverrides: {},
      platform: 'win32',
      shell: 'powershell',
      agentArgs: '--dangerously-skip-permissions'
    })
    const command = plan?.launchCommand ?? ''
    const attempts = attemptsFor(command)
    const [powershell, cmd] = attempts

    expect(powershell.startupCommand).toBeUndefined()
    expect(cmd.startupCommand).toBe(
      `opencode --dangerously-skip-permissions --prompt "fix 100"^%" of ""it"" & <x> | y ^ z 'q'"`
    )
    // Quotes cannot survive cmd /K argv, so this line is typed into cmd.exe instead.
    expect(cmd.startupCommandDeliveredInShellArgs).toBe(false)
    // Spawners look the winner up by the shell path that actually spawned.
    expect(windowsAttemptStartupCommand(attempts, cmd.shellPath)).toBe(cmd.startupCommand)
    expect(windowsAttemptStartupCommand(attempts, powershell.shellPath)).toBeUndefined()
  })

  it('runs a double-quoted override head behind PowerShell & in the cmd.exe fallback', () => {
    const plan = buildAgentStartupPlan({
      agent: 'opencode',
      prompt: 'fix it',
      cmdOverrides: { opencode: '"C:\\Program Files\\Vendor\\opencode.exe" --model "a b"' },
      platform: 'win32',
      shell: 'powershell'
    })
    const command = plan?.launchCommand ?? ''
    expect(command.startsWith('& "C:\\Program Files\\Vendor\\opencode.exe"')).toBe(true)
    expect(attemptsFor(command)[1].startupCommand).toBe(
      '"C:\\Program Files\\Vendor\\opencode.exe" --model "a b" --prompt "fix it"'
    )
  })

  it('refuses a typed & line whose single-quoted program arguments cmd.exe cannot carry', () => {
    const command = "& 'C:\\tools\\x.exe' a,b 'p & calc & q'"
    expect(convertPowerShellStartupCommandToCmd(command)).toBeNull()
    expect(attemptsFor(command)[1].startupCommand).toBeUndefined()
  })

  it('converts commas, @ and single quotes inside a double-quoted argument after PowerShell &', () => {
    expect(
      convertPowerShellStartupCommandToCmd(
        `& "C:\\Program Files\\Vendor\\opencode.exe" --allowedTools "Bash(git:*),Read" "it's @home"`
      )
    ).toBe(
      `"C:\\Program Files\\Vendor\\opencode.exe" --allowedTools "Bash(git:*),Read" "it's @home"`
    )
  })

  it('delivers a plain converted line in cmd.exe /K argv', () => {
    const cmd = attemptsFor("opencode '--dangerously-skip-permissions'")[1]
    expect(cmd.startupCommand).toBe('opencode --dangerously-skip-permissions')
    expect(cmd.shellArgs).toEqual([
      '/K',
      'chcp 65001 > nul & opencode --dangerously-skip-permissions'
    ])
    expect(cmd.startupCommandDeliveredInShellArgs).toBe(true)
  })

  it.each([
    [
      buildShellCommandFromArgv(['C:\\Program Files\\x\\opencode.exe', 'a b', ''], 'powershell'),
      '"C:\\Program Files\\x\\opencode.exe" "a b" ""'
    ],
    ["& opencode 'it''s' 'C:\\my dir\\'", `opencode it's "C:\\my dir\\\\"`],
    ["opencode '--yolo' '%PATH%'", 'opencode --yolo ^%"PATH"^%'],
    // A quoted URL would become start's window title, so bare words cmd accepts stay bare.
    ['start https://x/?a=1', 'start https://x/?a=1'],
    ["echo 'Ready!' ~/x 'a*b' 'café'", 'echo Ready! ~/x a*b café']
  ])('converts %j', (command, expected) => {
    expect(convertPowerShellStartupCommandToCmd(command)).toBe(expected)
  })

  it.each([
    'opencode $env:ORCA_ARGS',
    'opencode "a b"',
    'opencode --prompt-interactive "multi`nline"',
    "'opencode' 'x'",
    '"opencode" x',
    "opencode 'a'b",
    'opencode --% a',
    'opencode @args',
    'opencode a,b',
    'Remove-Item Env:X -ErrorAction SilentlyContinue; opencode',
    "if ($x) { opencode 'x' }",
    "opencode 'unterminated",
    // Typed line by line on main; one cmd line would run something else.
    "opencode 'a'\nopencode 'b'",
    "opencode 'a'\r\nopencode 'b'"
  ])('keeps %j unchanged', (command) => {
    expect(convertPowerShellStartupCommandToCmd(command)).toBeNull()
    expect(attemptsFor(command)[1].startupCommand).toBeUndefined()
  })

  it.each([
    ['is longer than cmd.exe can run', `opencode '${'x'.repeat(8192)}'`],
    ['grows past that limit once quoted for cmd', `opencode '${'x%'.repeat(3000)}'`]
  ])('keeps a line that %s unchanged', (_label, command) => {
    expect(convertPowerShellStartupCommandToCmd(command)).toBeNull()
    expect(attemptsFor(command)[1].startupCommand).toBeUndefined()
  })
})
