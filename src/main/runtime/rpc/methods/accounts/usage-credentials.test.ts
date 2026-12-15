import { mkdtempSync, rmSync } from 'node:fs'
import type * as nodeOs from 'node:os'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RpcContext } from '../../core'
import {
  _resetSecretStoreForTests,
  setSecretStore
} from '../../../../../shared/secure-storage/secret-store'
import { createOrcadSecretStore } from '../../../../orcad/credentials/orcad-secret-store'
import { readDeepSeekApiKey } from '../../../../deepseek/deepseek-api-key-store'
import { saveDeepSeekApiKeyCredential } from '../../../../deepseek/deepseek-credential-commands'
import { USAGE_CREDENTIAL_METHODS } from './usage-credentials'

// The key file lives under the home directory; point that at a disposable one.
const home = vi.hoisted(() => ({ dir: '' }))
vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof nodeOs>()),
  homedir: () => home.dir
}))

const statusMethod = USAGE_CREDENTIAL_METHODS.find(
  (method) => method.name === 'accounts.deepseekCredentialsStatus'
)!
const saveMethod = USAGE_CREDENTIAL_METHODS.find(
  (method) => method.name === 'accounts.deepseekSaveApiKey'
)!
const clearMethod = USAGE_CREDENTIAL_METHODS.find(
  (method) => method.name === 'accounts.deepseekClearApiKey'
)!

// These methods read no runtime ports: storage is host-local.
function context(): RpcContext {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the key methods touch no runtime services.
  return { runtime: {} } as unknown as RpcContext
}

let keyDir: string

beforeEach(async () => {
  home.dir = mkdtempSync(join(tmpdir(), 'orca-deepseek-rpc-home-'))
  keyDir = mkdtempSync(join(tmpdir(), 'orca-deepseek-rpc-keys-'))
  const store = createOrcadSecretStore()
  await store.prepare({
    keyDir,
    platform: 'linux',
    env: {},
    legacyKeyring: null,
    machineIdentity: () => '0123456789abcdef0123456789abcdef'
  })
  setSecretStore(store)
  vi.stubEnv('DEEPSEEK_API_KEY', '')
})

afterEach(() => {
  _resetSecretStoreForTests()
  vi.unstubAllEnvs()
  rmSync(home.dir, { recursive: true, force: true })
  rmSync(keyDir, { recursive: true, force: true })
})

it('reports no key before anything is saved', async () => {
  await expect(statusMethod.handler(undefined, context())).resolves.toEqual({
    apiKeyConfigured: false,
    envKeyConfigured: false,
    apiKeyProtection: null
  })
})

it('reports the DEEPSEEK_API_KEY environment fallback while nothing is saved', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'sk-env-fallback')
  await expect(statusMethod.handler(undefined, context())).resolves.toMatchObject({
    apiKeyConfigured: false,
    envKeyConfigured: true
  })
})

it('saves a key, reports it configured, and stores the trimmed value', async () => {
  const saved = await saveMethod.handler({ apiKey: '  sk-test-123  ' }, context())
  expect(saved).toMatchObject({
    apiKeyConfigured: true,
    envKeyConfigured: false,
    apiKeyProtection: 'sealed'
  })
  expect(await readDeepSeekApiKey()).toEqual({ apiKey: 'sk-test-123', source: 'saved' })
  await expect(statusMethod.handler(undefined, context())).resolves.toMatchObject({
    apiKeyConfigured: true,
    envKeyConfigured: false
  })
})

it('clears the saved key and reports the state as of before the save', async () => {
  await saveMethod.handler({ apiKey: 'sk-test-123' }, context())
  const cleared = await clearMethod.handler(undefined, context())
  expect(cleared).toMatchObject({ apiKeyConfigured: false, envKeyConfigured: false })
  expect(await readDeepSeekApiKey()).toEqual({ apiKey: null, source: null })
})

it('refuses a non-string key arriving over desktop IPC', async () => {
  await expect(saveDeepSeekApiKeyCredential(42)).rejects.toThrow(
    'DeepSeek API key must be a string'
  )
})
