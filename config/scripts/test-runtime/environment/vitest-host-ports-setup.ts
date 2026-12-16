import process from 'node:process'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach } from 'vitest'
import {
  setAppEnvironment,
  type AppEnvironment
} from '../../../../src/shared/app-lifecycle/app-environment'
import { setSecretStore } from '../../../../src/shared/secure-storage/secret-store'

// The harness owns its directory even when a suite replaces the fs module.
const { mkdtempSync, promises, rmSync } = process.getBuiltinModule('fs')

// Install benign host ports before tests; production correctly throws before entry installs them, while suites can override defaults afterward.

// Most suites never read a host data path; create its per-file directory only when needed.
let userData: string | undefined

function userDataPath(): string {
  return (userData ??= mkdtempSync(join(tmpdir(), 'orca-vitest-userdata-')))
}

// Windows keeps the tree busy for a few seconds after a suite's last reader dies (a journal
// finalizer, a killed child's working directory); one busy removal must not fail the file.
const LOCKED_REMOVAL_CODES = new Set(['EBUSY', 'ENOTEMPTY', 'EPERM'])

afterAll(async () => {
  if (!userData) {
    return
  }
  if (process.platform !== 'win32') {
    rmSync(userData, { recursive: true, force: true })
    return
  }
  for (let attempt = 1; ; attempt += 1) {
    try {
      await promises.rm(userData, { recursive: true, force: true })
      return
    } catch (error) {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Bun/node reject unknown lock codes with a bare ErrnoException-shaped error.
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= 24 || code === undefined || !LOCKED_REMOVAL_CODES.has(code)) {
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
})

// Return ciphertext distinct from input so forgotten sealing cannot pass.
const SEAL_PREFIX = 'vitest-sealed:'

// Let suites specify only relevant fake-host members rather than duplicate entire environment.
export function fakeAppEnvironment(overrides: Partial<AppEnvironment> = {}): AppEnvironment {
  return {
    getPath: (name) => (name === 'home' ? homedir() : name === 'temp' ? tmpdir() : userDataPath()),
    getAppPath: () => process.cwd(),
    getVersion: () => '0.0.0-test',
    isPackaged: () => false,
    onWillQuit: () => {},
    exit: () => {},
    getAppMetrics: () => [],
    ...overrides
  }
}

export function installFakeAppEnvironment(overrides: Partial<AppEnvironment> = {}): void {
  setAppEnvironment(fakeAppEnvironment(overrides))
}

beforeEach(() => {
  setAppEnvironment(fakeAppEnvironment())
  setSecretStore({
    isEncryptionAvailable: () => true,
    encryptString: (plainText) => Buffer.from(`${SEAL_PREFIX}${plainText}`),
    decryptString: (cipher) => {
      const text = cipher.toString()
      if (!text.startsWith(SEAL_PREFIX)) {
        throw new Error('vitest secret store: ciphertext was not produced by this store')
      }
      return text.slice(SEAL_PREFIX.length)
    },
    describeProtectionGap: () => null
  })
})
