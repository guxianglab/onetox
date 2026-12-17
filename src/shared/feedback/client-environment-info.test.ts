import { describe, expect, it } from 'vitest'
import {
  appendClientEnvironmentFooter,
  formatClientEnvironmentInfo,
  hasClientEnvironmentFooter,
  stripClientEnvironmentFooter
} from './client-environment-info'

const INFO = {
  appVersion: '1.4.214',
  platform: 'win32',
  osRelease: '10.0.26100',
  arch: 'x64',
  shell: 'C:\\Windows\\System32\\cmd.exe'
}

describe('client environment footer', () => {
  it('writes the current product prefix', () => {
    expect(formatClientEnvironmentInfo(INFO).split('\n')[0]).toBe('OneTox: 1.4.214')
  })

  it.each(['Orca:', 'OneTox:'])(
    'detects, does not re-append, and strips a prefilled %s footer',
    (prefix) => {
      const footer = `---\n${prefix} 1.4.214\nOS: win32 10.0.26100 (x64)\nShell: cmd`
      const draft = `Something broke\n\n${footer}\n\nalso see the log`
      expect(hasClientEnvironmentFooter(draft)).toBe(true)
      expect(appendClientEnvironmentFooter({ message: draft, info: INFO })).toBe(draft)
      // Stripping keeps the blank lines that surrounded the footer (pre-existing behavior);
      // either spelling of the prefilled footer must go.
      expect(stripClientEnvironmentFooter(draft)).toBe('Something broke\n\n\n\nalso see the log')
    }
  )

  it('keeps user text and still strips a Shell-less footer from either spelling', () => {
    for (const prefix of ['Orca:', 'OneTox:']) {
      const draft = `crash notes\n\n---\n${prefix} 1.4.214\nOS: win32 10.0.26100 (x64)`
      expect(stripClientEnvironmentFooter(draft)).toBe('crash notes\n\n')
    }
  })

  it('appends its own footer to a draft without one', () => {
    const appended = appendClientEnvironmentFooter({ message: 'crash notes', info: INFO })
    expect(appended).toContain('---\nOneTox: 1.4.214')
    expect(appendClientEnvironmentFooter({ message: appended, info: INFO })).toBe(appended)
  })
})
