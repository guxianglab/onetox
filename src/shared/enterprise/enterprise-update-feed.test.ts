import { describe, expect, it } from 'vitest'
import {
  ENTERPRISE_UPDATE_FEED_URL_ENV,
  isEnterpriseUpdateFeedConfigured,
  readEnterpriseUpdateFeedEnvValue,
  resolveEnterpriseUpdateFeedUrl
} from './enterprise-update-feed'

describe('enterprise update feed', () => {
  it('resolves http(s) feed URLs and trims trailing slashes and whitespace', () => {
    expect(
      resolveEnterpriseUpdateFeedUrl({
        [ENTERPRISE_UPDATE_FEED_URL_ENV]: 'http://upd.internal/onetox/'
      })
    ).toBe('http://upd.internal/onetox')
    expect(
      resolveEnterpriseUpdateFeedUrl({
        [ENTERPRISE_UPDATE_FEED_URL_ENV]: ' https://upd.internal/x '
      })
    ).toBe('https://upd.internal/x')
    expect(
      resolveEnterpriseUpdateFeedUrl({ [ENTERPRISE_UPDATE_FEED_URL_ENV]: 'HTTP://upd.internal' })
    ).toBe('HTTP://upd.internal')
  })

  it('treats a missing or blank variable as unconfigured', () => {
    expect(resolveEnterpriseUpdateFeedUrl({})).toBeNull()
    expect(resolveEnterpriseUpdateFeedUrl({ [ENTERPRISE_UPDATE_FEED_URL_ENV]: '   ' })).toBeNull()
    expect(isEnterpriseUpdateFeedConfigured({})).toBe(false)
    expect(readEnterpriseUpdateFeedEnvValue({})).toBeNull()
  })

  it('rejects non-http(s) schemes instead of failing deep inside a check', () => {
    for (const value of ['ftp://upd.internal/onetox', 'file://C:/feed', 'upd.internal/onetox']) {
      expect(resolveEnterpriseUpdateFeedUrl({ [ENTERPRISE_UPDATE_FEED_URL_ENV]: value })).toBeNull()
      expect(isEnterpriseUpdateFeedConfigured({ [ENTERPRISE_UPDATE_FEED_URL_ENV]: value })).toBe(
        false
      )
    }
    // The raw value is kept so the check-for-updates entry can report an invalid
    // configuration honestly instead of claiming no source is configured at all.
    expect(
      readEnterpriseUpdateFeedEnvValue({ [ENTERPRISE_UPDATE_FEED_URL_ENV]: 'ftp://upd.internal' })
    ).toBe('ftp://upd.internal')
  })
})
