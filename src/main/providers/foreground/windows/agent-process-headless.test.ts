import { describe, expect, it } from 'vitest'
import { resolveWindowsForegroundIdentity } from './agent-process'

describe('resolveWindowsForegroundIdentity headless one-shot rejection', () => {
  it('rejects headless dsh.exe --profile headless instead of falling back to the basename under a shell', () => {
    const candidates = [
      { pid: 100, ppid: 1, name: 'cmd.exe', command: 'cmd.exe', depth: 0 },
      {
        pid: 200,
        ppid: 100,
        name: 'dsh.exe',
        command: 'C:\\Users\\dev\\.local\\bin\\dsh.exe --profile headless',
        depth: 1
      }
    ]

    expect(resolveWindowsForegroundIdentity(candidates, 'cmd.exe', undefined)).toEqual({
      processName: null
    })
  })

  it('rejects headless dsh.exe on direct wrapper resolution too', () => {
    const candidates = [
      {
        pid: 200,
        ppid: 100,
        name: 'dsh.exe',
        command: 'C:\\Users\\dev\\.local\\bin\\dsh.exe --dump-config',
        depth: 0
      }
    ]

    expect(resolveWindowsForegroundIdentity(candidates, 'dsh.exe', undefined)).toEqual({
      processName: null
    })
  })

  it('still recognizes interactive dsh.exe and empty-command basename fallback', () => {
    expect(
      resolveWindowsForegroundIdentity(
        [
          { pid: 100, ppid: 1, name: 'cmd.exe', command: 'cmd.exe', depth: 0 },
          {
            pid: 200,
            ppid: 100,
            name: 'dsh.exe',
            command: 'C:\\Users\\dev\\.local\\bin\\dsh.exe',
            depth: 1
          }
        ],
        'cmd.exe',
        undefined
      )
    ).toEqual({ processName: 'dsh', processId: 200 })

    expect(
      resolveWindowsForegroundIdentity(
        [
          { pid: 100, ppid: 1, name: 'cmd.exe', command: 'cmd.exe', depth: 0 },
          { pid: 200, ppid: 100, name: 'dsh.exe', command: '', depth: 1 }
        ],
        'cmd.exe',
        undefined
      )
    ).toEqual({ processName: 'dsh', processId: 200 })
  })
})
