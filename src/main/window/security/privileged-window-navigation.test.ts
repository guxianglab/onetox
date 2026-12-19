import { describe, expect, it } from 'vitest'
import { normalizePrivilegedExternalUrl } from './privileged-window-navigation'

describe('normalizePrivilegedExternalUrl', () => {
  it('allows safe http(s) URLs through the external browser path', () => {
    expect(normalizePrivilegedExternalUrl('https://console.onorca.dev')).toBe(
      'https://console.onorca.dev/'
    )
    expect(normalizePrivilegedExternalUrl('http://docs.example.com/guide')).toBe(
      'http://docs.example.com/guide'
    )
  })

  it('privileges no mailto by default: every mailto goes to the browser path and is refused', () => {
    // No upstream support mailto is privileged; enterprise deployments add their own addresses.
    expect(normalizePrivilegedExternalUrl('mailto:help@stably.ai')).toBeNull()
    expect(normalizePrivilegedExternalUrl('  MAILTO:Help@Stably.ai  ')).toBeNull()
    expect(normalizePrivilegedExternalUrl('mailto:someone-else@example.com')).toBeNull()
  })

  it('rejects mailto query/header smuggling and non-http schemes', () => {
    expect(
      normalizePrivilegedExternalUrl('mailto:help@stably.ai?body=hello&attach=/etc/passwd')
    ).toBeNull()
    expect(
      normalizePrivilegedExternalUrl('mailto:help@stably.ai?bcc=attacker@example.com')
    ).toBeNull()
    expect(
      normalizePrivilegedExternalUrl('mailto:help@stably.ai%0Abcc:attacker@example.com')
    ).toBeNull()
    expect(normalizePrivilegedExternalUrl('javascript:alert(1)')).toBeNull()
    expect(normalizePrivilegedExternalUrl('file:///etc/passwd')).toBeNull()
  })
})
