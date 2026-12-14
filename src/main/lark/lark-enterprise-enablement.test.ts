// Review round 2: the enterprise production enablement chain. A cloud-session allowlist can
// never turn the connector on in that edition (no session is ever loaded), so the deployment's
// configured intranet `ONETOX_LARK_*` endpoints are the production switch. These tests walk the
// shared construction chain — real `larkConnectorOn` gate, real host installer, real
// `bots.lark.*` guard — proving an intranet deployment starts and answers RPC, and an
// unconfigured one stays fail-closed instead of reaching a public Feishu/Lark host.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installLarkHost } from './lark-host-install'
import { LarkHostService } from './lark-host-service'
import { BOT_LARK_METHODS } from '../runtime/rpc/methods/bots-lark'
import type {
  ConnectorLarkResult,
  ConnectorLarkState
} from '../../shared/connector-bot-lark-contract'
import { BOT_LARK_OFF } from '../../shared/connector-bot-lark-contract'

const ENV_KEYS = [
  'ONETOX_EDITION',
  'ONETOX_LARK_OPEN_API_BASE_URL',
  'ONETOX_LARK_ACCOUNTS_BASE_URL'
] as const
const savedEnv = new Map<string, string | undefined>()

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv.set(key, process.env[key])
    delete process.env[key]
  }
  // Vitest workers default to the upstream edition; the enterprise chain is what is under test.
  process.env.ONETOX_EDITION = 'enterprise'
})

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv.get(key) === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = savedEnv.get(key)
    }
  }
})

type StateMethodDeclaration = {
  handler: (
    params: null,
    context: { runtime: { larkHost: unknown; bots: { list: () => readonly unknown[] } } }
  ) => Promise<ConnectorLarkResult<ConnectorLarkState>>
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the test drives the declared bots.lark.state handler; its params are null and its context only reads runtime.larkHost.
const stateMethod = BOT_LARK_METHODS.find(
  (method) => method.name === 'bots.lark.state'
) as unknown as StateMethodDeclaration

class StubLarkHostService extends LarkHostService {
  override async start(): Promise<void> {}
  override async listAppStates() {
    return []
  }
}

describe('enterprise intranet lark enablement', () => {
  const dirs: string[] = []
  const tempDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'lark-enterprise-'))
    dirs.push(dir)
    return dir
  }

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  function installWithDefaultGate(
    loadService: () => Promise<{
      LarkHostService: typeof LarkHostService
    }>
  ) {
    const instances: unknown[] = []
    const installed = installLarkHost({
      deps: {
        userDataPath: tempDir(),
        getBots: () => [],
        seam: () => null,
        host: () => ({})
      },
      onInstance: (service) => instances.push(service),
      // No isEnabled override: the shared construction chain gates on the real switch.
      loadService
    })
    return { installed, instances }
  }

  it('activates the host and answers bots.lark.state when intranet endpoints are configured', async () => {
    process.env.ONETOX_LARK_OPEN_API_BASE_URL = 'https://open.feishu.internal/'
    process.env.ONETOX_LARK_ACCOUNTS_BASE_URL = 'https://accounts.feishu.internal/'

    const { installed, instances } = installWithDefaultGate(async () => ({
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub is structurally a LarkHostService for the installer's contract.
      LarkHostService: StubLarkHostService as unknown as typeof LarkHostService
    }))
    const host = await installed.ensureStarted()
    expect(host).toBeInstanceOf(StubLarkHostService)
    expect(instances.at(-1)).toBe(host)

    const result = await stateMethod.handler(null, {
      runtime: { larkHost: host, bots: { list: () => [] } }
    })
    expect(result).toEqual({ ok: true, value: { apps: [] } })
    expect(result).not.toEqual({ ok: false, error: BOT_LARK_OFF })

    installed.stop()
    expect(instances.at(-1)).toBeNull()
  })

  it('stays off and refuses RPC with lark_off without configured endpoints', async () => {
    const { installed, instances } = installWithDefaultGate(async () => ({
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub is structurally a LarkHostService for the installer's contract.
      LarkHostService: StubLarkHostService as unknown as typeof LarkHostService
    }))
    expect(await installed.ensureStarted()).toBeNull()
    expect(instances).toEqual([])

    const result = await stateMethod.handler(null, {
      runtime: { larkHost: null, bots: { list: () => [] } }
    })
    expect(result).toEqual({ ok: false, error: BOT_LARK_OFF })
    installed.stop()
  })

  it('keeps the upstream cloud allowlist as the only switch outside the enterprise edition', async () => {
    process.env.ONETOX_EDITION = 'upstream'
    process.env.ONETOX_LARK_OPEN_API_BASE_URL = 'https://open.feishu.internal/'
    const { installed } = installWithDefaultGate(async () => ({
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub is structurally a LarkHostService for the installer's contract.
      LarkHostService: StubLarkHostService as unknown as typeof LarkHostService
    }))
    expect(await installed.ensureStarted()).toBeNull()
    installed.stop()
  })
})
