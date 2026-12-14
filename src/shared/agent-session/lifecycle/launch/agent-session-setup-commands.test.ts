import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  agentSessionSignInCommand,
  agentSessionSignInDisplayCommand
} from './agent-session-setup-commands'

const signIn = (
  agent: string,
  commandOverride: string | undefined,
  shell: 'posix' | 'powershell' | 'cmd' | null,
  account?: 'system'
) => agentSessionSignInCommand(agent, { remote: false, shell, commandOverride, account })

const psBareLookup = (name: string) =>
  `& ($(if ($c = Get-Command '${name}' -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1) { $c } else { Get-Command '${name}' -CommandType ExternalScript -ErrorAction Stop | Select-Object -First 1 })).Source`

describe('sign-in honors the Command setting', () => {
  it('keeps the stock bare line without a usable override or when naming only the stock CLI', () => {
    expect(signIn('opencode', undefined, 'posix')).toBe('opencode auth login')
    expect(signIn('opencode', '  ', 'powershell')).toBe('opencode auth login')
    expect(signIn('opencode', 'opencode', 'posix')).toBe('opencode auth login')
    expect(signIn('opencode', 'opencode', 'powershell')).toBe('opencode auth login')
    expect(signIn('opencode', 'OPENCODE', 'powershell')).toBe('opencode auth login')
    // Chat refuses a Command with shell expansion, so sign-in falls back like it.
    expect(signIn('opencode', '$HOME/bin/opencode', 'posix')).toBe('opencode auth login')
  })

  it('quotes the configured program per shell', () => {
    expect(signIn('opencode', "'/opt/my tools/opencode'", 'posix')).toBe(
      "command env '/opt/my tools/opencode' auth login"
    )
    expect(signIn('opencode', 'opencode --profile x', 'powershell')).toBe(
      `${psBareLookup('opencode')} --profile x auth login`
    )
    expect(signIn('dsh', 'my-dsh', 'powershell')).toBe(`${psBareLookup('my-dsh')} web`)
    expect(signIn('opencode', '"C:\\My Tools\\opencode.exe"', 'powershell')).toBe(
      "& 'C:\\My Tools\\opencode.exe' auth login"
    )
    expect(signIn('opencode', '"C:\\O\'Neil\\opencode.exe"', 'powershell')).toBe(
      "& 'C:\\O''Neil\\opencode.exe' auth login"
    )
    expect(signIn('opencode', 'node -r.\\hook.js opencode.js', 'powershell')).toBe(
      `${psBareLookup('node')} '-r.\\hook.js' opencode.js auth login`
    )
    expect(signIn('opencode', '"C:\\My Tools\\opencode.exe"', 'cmd')).toBe(
      '"C:\\My Tools\\opencode.exe" auth login'
    )
    expect(signIn('opencode', 'C:\\tools\\opencode.exe', 'cmd')).toBe(
      '"C:\\tools\\opencode.exe" auth login'
    )
    expect(signIn('opencode', 'path\\to\\opencode.exe', 'cmd')).toBe(
      '"path\\to\\opencode.exe" auth login'
    )
    expect(signIn('opencode', 'TIME.exe -p opencode', 'cmd')).toBe(
      '"TIME.exe" -p opencode auth login'
    )
    expect(signIn('opencode', '"C:\\My Tools\\opencode.exe"', null)).toBe('opencode auth login')
    expect(signIn('opencode', 'C:/tools/opencode.exe', 'cmd')).toBe(
      '"C:/tools/opencode.exe" auth login'
    )
    expect(signIn('opencode', 'mise exec -- opencode', 'powershell')).toBe(
      `${psBareLookup('mise')} exec '--' opencode auth login`
    )
  })

  it('omits shell-dispatch wrappers from the human-readable display command', () => {
    expect(
      agentSessionSignInDisplayCommand('opencode', {
        remote: false,
        shell: 'powershell',
        commandOverride: 'opencode --profile x'
      })
    ).toBe('opencode --profile x auth login')
    expect(
      agentSessionSignInDisplayCommand('opencode', {
        remote: false,
        shell: 'posix',
        commandOverride: "'/opt/my tools/opencode'"
      })
    ).toBe('/opt/my tools/opencode auth login')
    expect(
      agentSessionSignInDisplayCommand('opencode', {
        remote: false,
        shell: 'posix',
        account: 'system',
        commandOverride: 'my-opencode --verbose'
      })
    ).toBe('my-opencode --verbose auth login')
  })

  it('falls back to the stock line where a shell would change the Command', () => {
    expect(signIn('opencode', '~/bin/opencode.exe', 'cmd')).toBe('opencode auth login')
    expect(signIn('opencode', 'node ~/opencode.js', 'powershell')).toBe('opencode auth login')
    expect(signIn('opencode', `opencode.exe -c 'a="b"'`, 'powershell')).toBe('opencode auth login')
    expect(signIn('opencode', '~\\bin\\opencode.exe', 'posix')).toBe('opencode auth login')
    expect(signIn('opencode', 'node C:\\w.js "--%" "a b"', 'powershell')).toBe(
      'opencode auth login'
    )
    expect(signIn('opencode', '-x opencode', 'posix')).toBe('opencode auth login')
    expect(signIn('opencode', 'a=b', 'posix')).toBe('opencode auth login')
    expect(signIn('opencode', './a=b', 'posix')).toBe('opencode auth login')
    expect(signIn('opencode', '/opt/a=b/opencode', 'posix')).toBe('opencode auth login')
  })

  it('parses a Windows Command on Windows even in Git Bash', () => {
    const line = agentSessionSignInCommand('opencode', {
      remote: false,
      shell: 'posix',
      platform: 'win32',
      commandOverride: 'node "C:\\My Tools\\opencode.js"'
    })
    expect(line).toBe(`command env node 'C:'"\\\\"'My Tools'"\\\\"'opencode.js' auth login`)
  })

  it('runs the configured program for a system sign-in in every shell', () => {
    const override = '"C:\\My Tools\\opencode.exe"'
    expect(signIn('opencode', override, 'powershell', 'system')).toBe(
      "& 'C:\\My Tools\\opencode.exe' auth login"
    )
    expect(signIn('opencode', override, 'cmd', 'system')).toMatch(
      /"C:\\My Tools\\opencode\.exe" auth login$/
    )
    // Bare overrides resolve past PowerShell functions/aliases via Get-Command (preferring Application).
    expect(signIn('opencode', 'OPENCODE --verbose', 'powershell', 'system')).toBe(
      `${psBareLookup('OPENCODE')} --verbose auth login`
    )
    expect(signIn('opencode', 'my-opencode --verbose', 'powershell', 'system')).toBe(
      `${psBareLookup('my-opencode')} --verbose auth login`
    )
  })

  // Why real shells: the line must reach the configured external executable past builtins, keywords and functions.
  it.skipIf(process.platform === 'win32')(
    'sh, bash, zsh and fish run builtin-named, keyword-named, shadowed and home-relative programs',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'orca-sign-in-'))
      try {
        const bin = join(root, 'my bin')
        mkdirSync(bin)
        for (const name of ['echo', 'begin', 'time', 'opencode']) {
          writeFileSync(join(bin, name), `#!/bin/sh\nprintf '%s\\n' "$@" > "${root}/argv"\n`)
          chmodSync(join(bin, name), 0o755)
        }
        const env = { ...process.env, HOME: root, PATH: `${bin}:${process.env.PATH ?? ''}` }
        const shells = ['sh', 'bash', 'zsh', 'fish'].filter((shell) => {
          try {
            execFileSync('/bin/sh', ['-c', `command -v ${shell}`], { stdio: 'ignore' })
            return true
          } catch {
            return false
          }
        })
        for (const shell of shells) {
          for (const command of [
            "echo --x 'y z'",
            "begin --x 'y z'",
            "time --x 'y z'",
            "'~/my bin/begin' --x 'y z'"
          ]) {
            rmSync(join(root, 'argv'), { force: true })
            execFileSync(shell, ['-c', signIn('opencode', command, 'posix') ?? 'false'], { env })
            expect(readFileSync(join(root, 'argv'), 'utf8'), `${shell}: ${command}`).toBe(
              '--x\ny z\nauth\nlogin\n'
            )
          }
          // Shadow both `env` and `opencode` with shell functions; the sign-in line must still invoke the external binary.
          rmSync(join(root, 'argv'), { force: true })
          const shadow =
            shell === 'fish'
              ? 'function env; echo SHADOW_ENV; exit 99; end; function opencode; echo SHADOW_OPENCODE; exit 98; end; '
              : 'env() { echo SHADOW_ENV; return 99; }; opencode() { echo SHADOW_OPENCODE; return 98; }; '
          execFileSync(
            shell,
            ['-c', `${shadow}${signIn('opencode', "opencode --x 'y z'", 'posix')}`],
            {
              env
            }
          )
          expect(
            readFileSync(join(root, 'argv'), 'utf8'),
            `${shell}: shadowed env & opencode`
          ).toBe('--x\ny z\nauth\nlogin\n')
        }
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }
  )

  it.skipIf(process.platform === 'win32')(
    'POSIX sh runs quoted and builtin-named programs for a system sign-in',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'orca-sign-in-'))
      try {
        const dir = join(root, `a b "q`)
        mkdirSync(dir)
        const program = join(dir, 'opencode')
        writeFileSync(program, `#!/bin/sh\nprintf '%s\\n' "$@" > "${root}/argv"\n`)
        chmodSync(program, 0o755)
        const line = signIn('opencode', `'${program}' --x 'y z'`, 'posix', 'system')
        execFileSync('/bin/sh', ['-c', line ?? 'false'])
        expect(readFileSync(join(root, 'argv'), 'utf8')).toBe('--x\ny z\nauth\nlogin\n')

        const bin = join(root, 'bin')
        mkdirSync(bin)
        const echoBin = join(bin, 'echo')
        writeFileSync(echoBin, `#!/bin/sh\nprintf '%s\\n' "$@" > "${root}/argv"\n`)
        chmodSync(echoBin, 0o755)
        rmSync(join(root, 'argv'), { force: true })
        const echoLine = signIn('opencode', "echo --x 'y z'", 'posix', 'system')
        expect(echoLine).not.toContain('exec command ')
        execFileSync('/bin/sh', ['-c', echoLine ?? 'false'], {
          env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` }
        })
        expect(readFileSync(join(root, 'argv'), 'utf8')).toBe('--x\ny z\nauth\nlogin\n')
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }
  )
})
