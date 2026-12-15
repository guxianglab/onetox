// @vitest-environment happy-dom
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import type { DeepSeekCredentialsStatus } from '../../../../../../shared/agent-accounts/usage-credentials/deepseek-credentials-status'
import { setRendererUiLanguage } from '@/i18n/i18n'
import { DeepSeekAccountsSection } from './accounts-pane-deepseek-section'

type CredentialsApi = {
  getStatus: () => Promise<DeepSeekCredentialsStatus>
  saveApiKey: (key: string) => Promise<DeepSeekCredentialsStatus>
  clearApiKey: () => Promise<DeepSeekCredentialsStatus>
}

const notConfigured: DeepSeekCredentialsStatus = {
  apiKeyConfigured: false,
  envKeyConfigured: false,
  apiKeyProtection: null
}

const configured: DeepSeekCredentialsStatus = {
  apiKeyConfigured: true,
  envKeyConfigured: false,
  apiKeyProtection: 'sealed'
}

const originalApi = window.api
let credentials: CredentialsApi

beforeAll(async () => {
  await setRendererUiLanguage('en')
})

afterEach(() => {
  cleanup()
  window.api = originalApi
})

afterAll(() => {
  vi.restoreAllMocks()
})

async function renderSection(): Promise<void> {
  render(
    <StrictMode>
      <DeepSeekAccountsSection />
    </StrictMode>
  )
}

it('reports an unconfigured key with the save row disabled until a draft is typed', async () => {
  credentials = {
    getStatus: vi.fn().mockResolvedValue(notConfigured),
    saveApiKey: vi.fn(),
    clearApiKey: vi.fn()
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only supplies window.api.deepseekCredentials read by the section.
  window.api = { ...originalApi, deepseekCredentials: credentials } as typeof window.api
  await renderSection()

  expect(await screen.findByText('No DeepSeek API key linked')).toBeTruthy()
  expect(screen.getByText('Not saved')).toBeTruthy()
  const save = screen.getByRole('button', { name: 'Save' })
  expect(save).toHaveProperty('disabled', true)

  fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'sk-test-123' } })
  expect(save).toHaveProperty('disabled', false)
  expect(credentials.saveApiKey).not.toHaveBeenCalled()
})

it('saves the typed key and reflects the configured status with replace and forget', async () => {
  let saved = false
  credentials = {
    getStatus: vi.fn(() => Promise.resolve(saved ? configured : notConfigured)),
    saveApiKey: vi.fn(async () => {
      saved = true
      return configured
    }),
    clearApiKey: vi.fn()
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only supplies window.api.deepseekCredentials read by the section.
  window.api = { ...originalApi, deepseekCredentials: credentials } as typeof window.api
  await renderSection()

  fireEvent.change(await screen.findByLabelText('API key'), { target: { value: '  sk-test-123  ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => {
    expect(credentials.saveApiKey).toHaveBeenCalledWith('sk-test-123')
  })
  expect(await screen.findByText('API key saved')).toBeTruthy()
  expect(screen.getByText('Saved')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Replace' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Forget key' })).toBeTruthy()
})

it('forgets the saved key and returns to the unconfigured state', async () => {
  let saved = true
  credentials = {
    getStatus: vi.fn(() => Promise.resolve(saved ? configured : notConfigured)),
    saveApiKey: vi.fn(),
    clearApiKey: vi.fn(async () => {
      saved = false
      return notConfigured
    })
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only supplies window.api.deepseekCredentials read by the section.
  window.api = { ...originalApi, deepseekCredentials: credentials } as typeof window.api
  await renderSection()

  fireEvent.click(await screen.findByRole('button', { name: 'Forget key' }))

  await waitFor(() => {
    expect(credentials.clearApiKey).toHaveBeenCalledTimes(1)
  })
  expect(await screen.findByText('No DeepSeek API key linked')).toBeTruthy()
})

it('shows the sealed-elsewhere notice and blocks replace, but keeps forget available', async () => {
  credentials = {
    getStatus: vi
      .fn()
      .mockResolvedValue({ ...configured, apiKeyUnreadable: 'sealed-elsewhere' }),
    saveApiKey: vi.fn(),
    clearApiKey: vi.fn()
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only supplies window.api.deepseekCredentials read by the section.
  window.api = { ...originalApi, deepseekCredentials: credentials } as typeof window.api
  await renderSection()

  expect(
    await screen.findByText(
      'Saved by another Orca app on this computer, which this one cannot read. Change it in that app, or forget it here.'
    )
  ).toBeTruthy()
  expect(screen.getByLabelText('API key')).toHaveProperty('disabled', true)
  expect(screen.getByRole('button', { name: 'Replace' })).toHaveProperty('disabled', true)
  expect(screen.getByRole('button', { name: 'Forget key' })).toHaveProperty('disabled', false)
})

it('reports the DEEPSEEK_API_KEY environment fallback while nothing is saved', async () => {
  credentials = {
    getStatus: vi.fn().mockResolvedValue({ ...notConfigured, envKeyConfigured: true }),
    saveApiKey: vi.fn(),
    clearApiKey: vi.fn()
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only supplies window.api.deepseekCredentials read by the section.
  window.api = { ...originalApi, deepseekCredentials: credentials } as typeof window.api
  await renderSection()

  expect(await screen.findByText('Using DEEPSEEK_API_KEY from environment')).toBeTruthy()
})
