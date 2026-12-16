import type { PreloadApi } from '../../../../../preload/api-types'

export function createDeepSeekCredentialsApi(): PreloadApi['deepseekCredentials'] {
  const status = {
    detailsUnavailable: true,
    apiKeyConfigured: false,
    envKeyConfigured: false,
    apiKeyProtection: null
  }
  const unsupported = () =>
    Promise.reject(
      new Error(
        'DeepSeek API keys can only be changed in the desktop app on the computer running OneTox.'
      )
    )
  return {
    getStatus: () => Promise.resolve(status),
    saveApiKey: unsupported,
    clearApiKey: unsupported
  }
}

export function createOpenCodeGoCredentialsApi(): PreloadApi['opencodeGoCredentials'] {
  const notConfigured = { apiKeyConfigured: false }
  return {
    getStatus: () => Promise.resolve(notConfigured),
    saveApiKey: () =>
      Promise.reject(new Error('OpenCode Go key storage is only available in the desktop app.')),
    clearApiKey: () => Promise.resolve(notConfigured)
  }
}
