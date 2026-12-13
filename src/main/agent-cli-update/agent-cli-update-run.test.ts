import { beforeEach, describe, expect, it, vi } from 'vitest'

const { findOwnAgentCli, latestAgentCliRelease, readAgentCliVersion, runProcess } = vi.hoisted(
  () => ({
    findOwnAgentCli: vi.fn(),
    latestAgentCliRelease: vi.fn(),
    readAgentCliVersion: vi.fn(),
    runProcess: vi.fn()
  })
)

vi.mock('@orca/process-host', () => ({ runProcess }))
vi.mock('./agent-cli-own-install', () => ({ findOwnAgentCli }))
vi.mock('../agent-launch/preflight/agent-cli-version-probe', () => ({ readAgentCliVersion }))
// The launcher file stays put while the version behind it changes.
vi.mock('../native-chat/agent-model-catalog/agent-model-catalog-input-stamp', () => ({
  agentModelCatalogInputStamp: async () => 'launcher'
}))
vi.mock('../native-chat/agent-model-catalog/agent-model-catalog-store', () => ({
  agentModelCatalogStore: { expireLaunchScopes: () => {} }
}))
// The mirror env stays real: its reading of ONETOX_NPM_REGISTRY_BASE_URL is what runs in production.
vi.mock('./agent-cli-latest-release', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  latestAgentCliRelease
}))
vi.mock('./agent-cli-model-requirements', () => ({ readModelsNeedingCliUpdate: async () => [] }))

import { checkAgentCliUpdates, runAgentCliUpdate } from './agent-cli-update-service'
import { readEnvironmentVariable } from '../../shared/shell/launch/environment-overlay'

const cliAt = (program: string) => ({
  program,
  realPath: program,
  env: {},
  command: 'opencode',
  version: { prefixArgs: [], env: {} }
})

// The CLIs on disk and the one a new chat finds; the updater changes them as a real one would.
let onDisk = new Map<string, string>()
let found = ''
let update = () => {}

beforeEach(() => {
  vi.resetAllMocks()
  findOwnAgentCli.mockImplementation(async () => cliAt(found))
  readAgentCliVersion.mockImplementation(async ({ program }: { program: string }) => ({
    version: onDisk.get(program) ?? null
  }))
  runProcess.mockImplementation(async () => {
    update()
    return { code: 0, stdout: '', stderr: '', timedOut: false }
  })
  latestAgentCliRelease.mockResolvedValue('2.0.0')
})

describe('runAgentCliUpdate', () => {
  it('reads the CLI a new chat finds once the update moved it', async () => {
    onDisk = new Map([['/old/bin/opencode', '1.0.0']])
    found = '/old/bin/opencode'
    update = () => {
      onDisk.set('/new/bin/opencode', '2.0.0')
      found = '/new/bin/opencode'
    }

    expect(await runAgentCliUpdate('opencode', {})).toEqual({ ok: true })
  })

  it('answers checks asked before and during an update with the updated version', async () => {
    onDisk = new Map([['/slow/bin/opencode', '1.0.0']])
    found = '/slow/bin/opencode'
    update = () => onDisk.set('/slow/bin/opencode', '2.0.0')
    let lookupStarted = () => {}
    const started = new Promise<void>((resolve) => {
      lookupStarted = resolve
    })
    let answerLookup = () => {}
    latestAgentCliRelease.mockImplementationOnce(() => {
      lookupStarted()
      return new Promise((resolve) => {
        answerLookup = () => resolve('2.0.0')
      })
    })

    const before = checkAgentCliUpdates({}, ['opencode'])
    await started
    const run = runAgentCliUpdate('opencode', {})
    const during = checkAgentCliUpdates({}, ['opencode'])
    answerLookup()

    expect(await run).toEqual({ ok: true })
    expect(await before).toEqual({ updates: [], current: ['opencode'] })
    expect(await during).toEqual({ updates: [], current: ['opencode'] })
  })

  it('reports success when the update fails but the CLI is already the latest', async () => {
    onDisk = new Map([['/b/bin/opencode', '1.0.0']])
    found = '/b/bin/opencode'
    expect(await checkAgentCliUpdates({}, ['opencode'])).toMatchObject({
      updates: [{ agent: 'opencode' }],
      current: []
    })
    // The desktop app updated the CLI its wrapper runs; `opencode upgrade` can't detect that install.
    onDisk.set('/b/bin/opencode', '2.0.0')
    runProcess.mockResolvedValue({ code: 1, stdout: '', stderr: 'unsupported', timedOut: false })

    expect(await runAgentCliUpdate('opencode', {})).toEqual({ ok: true })
  })

  it('names the CLI Orca reads when the update landed in a copy shadowed by it', async () => {
    onDisk = new Map([
      ['/npm/bin/opencode', '1.0.0'],
      ['/home/bin/opencode', '1.0.0']
    ])
    found = '/npm/bin/opencode'
    update = () => onDisk.set('/home/bin/opencode', '2.0.0')

    const failed = await runAgentCliUpdate('opencode', {})

    expect(failed).toMatchObject({ ok: false })
    expect(failed.ok ? '' : failed.output).toContain(
      'Orca reads OpenCode 1.0.0 from /npm/bin/opencode; the latest release is 2.0.0.'
    )
    // The user drops the shadowing PATH entry; the check now reads the updated copy at its latest release.
    found = '/home/bin/opencode'
    expect(await checkAgentCliUpdates({}, ['opencode'])).toEqual({
      updates: [],
      current: ['opencode']
    })
  })

  it('hands a configured npm mirror to the updater child, and none without one', async () => {
    onDisk = new Map([['/bin/opencode', '1.0.0']])
    found = '/bin/opencode'
    // Windows children resolve variables case-insensitively, so a public registry the parent
    // inherited under any spelling must not mask the mirror the child is handed.
    const registryEnv = {
      MIRROR_MARKER: 'kept',
      NPM_CONFIG_REGISTRY: 'https://registry.npmjs.org'
    }
    const cli = { ...cliAt('/bin/opencode'), env: registryEnv }
    findOwnAgentCli.mockImplementation(async () => cli)
    const childEnv = (): Record<string, string> =>
      (runProcess.mock.lastCall as unknown as [{ env: Record<string, string> }])[0].env

    process.env.ONETOX_NPM_REGISTRY_BASE_URL = 'https://npm.intranet.example/data/'
    try {
      await runAgentCliUpdate('opencode', {})
      const env = childEnv()
      expect(readEnvironmentVariable(env, 'npm_config_registry')).toBe(
        'https://npm.intranet.example/data'
      )
      expect(env.MIRROR_MARKER).toBe('kept')
      if (process.platform === 'win32') {
        // Exactly one spelling of the registry variable survives, and it points at the mirror.
        const aliases = Object.keys(env).filter(
          (key) => key.toUpperCase() === 'NPM_CONFIG_REGISTRY'
        )
        expect(aliases).toEqual(['NPM_CONFIG_REGISTRY'])
        expect(env[aliases[0]]).toBe('https://npm.intranet.example/data')
      }

      delete process.env.ONETOX_NPM_REGISTRY_BASE_URL
      await runAgentCliUpdate('opencode', {})
      expect(childEnv()).toEqual(registryEnv)
    } finally {
      delete process.env.ONETOX_NPM_REGISTRY_BASE_URL
    }
  })
})
