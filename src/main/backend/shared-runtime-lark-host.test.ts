// Review round 3: `createSharedOrcaRuntime` discarded `installLarkHost`'s returned stop, so
// neither production host ever unwatched the connector switch or stopped the running Feishu/Lark
// host at shutdown. These tests walk the production installation function itself — an enabled
// instance answers through `runtime.larkHost`, and the same stop the desktop/backend cleanup
// chains now register clears the host, tears the instance down and unregisters the listener.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { ORCA_CLOUD_LARK_CONNECTOR_FLAG } from '../../shared/orca-profiles/orca-cloud-capabilities'
import { createDefaultLocalOrcaProfile } from '../../shared/orca-profiles/orca-profiles'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { BackendServiceCleanup } from './service-composition'
import {
  initializeActiveTeamProfile,
  observeActiveTeamSession
} from '../orca-profiles/cloud-auth/active-team-capabilities'
import { LarkHostService } from '../lark/lark-host-service'
import type { LarkHostServiceDeps } from '../lark/lark-host-service'
import { installSharedRuntimeLarkHost } from './shared-runtime-construction'
import { registerOrcadRuntimeShutdownSteps } from '../orcad/host-runtime/orcad-runtime-attachments'

const identity = {
  userId: 'user_shared_lark_stop',
  cloudProfileId: 'cloud_shared_lark_stop',
  email: 'tester@example.test',
  linkedAt: 1
}
const cloudProfile = { ...createDefaultLocalOrcaProfile(1), cloud: identity }

function flagSession(flagValue: boolean) {
  return {
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: 2,
    identity,
    capabilities: { flags: { [ORCA_CLOUD_LARK_CONNECTOR_FLAG]: flagValue }, refreshedAt: 1 }
  }
}

async function setConnectorFlag(flagValue: boolean | null): Promise<void> {
  observeActiveTeamSession(
    '/orca',
    cloudProfile.id,
    flagValue === null ? undefined : flagSession(flagValue)
  )
  await Promise.resolve()
}

/** Drains the installer's async activation chain (dynamic import + instance handoff). */
async function flushActivation(): Promise<void> {
  for (let round = 0; round < 5; round++) {
    await new Promise<void>((resolve) => setImmediate(resolve))
  }
}

class RecordingLarkHostService extends LarkHostService {
  static readonly created: RecordingLarkHostService[] = []
  stoppedCalls = 0

  constructor(deps: LarkHostServiceDeps) {
    super(deps)
    RecordingLarkHostService.created.push(this)
  }

  override async start(): Promise<void> {}
  override stop(): void {
    this.stoppedCalls += 1
  }
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the installer only reads bots.list/update and getExternalConversationSeam and assigns runtime.larkHost; the stub service never calls back into the runtime.
const runtime = {
  larkHost: null,
  bots: {
    list: () => [],
    update: async () => {
      throw new Error('onOwnerPaired is not exercised by these tests')
    }
  },
  getExternalConversationSeam: () => null
} as unknown as OrcaRuntimeService

const savedEnv = new Map<string, string | undefined>()

describe('the shared runtime lark host shutdown stop', () => {
  const dirs: string[] = []
  const tempDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'shared-lark-stop-'))
    dirs.push(dir)
    return dir
  }
  let savedSlot: PropertyDescriptor | undefined
  const appEnvSlot = Symbol.for('orca.host.appEnvironment')

  beforeEach(() => {
    RecordingLarkHostService.created.length = 0
    for (const key of [
      'ONETOX_EDITION',
      'ONETOX_LARK_OPEN_API_BASE_URL',
      'ONETOX_LARK_ACCOUNTS_BASE_URL',
      'ORCA_TEST_LARK_CONNECTOR'
    ] as const) {
      savedEnv.set(key, process.env[key])
      delete process.env[key]
    }
    savedSlot = Object.getOwnPropertyDescriptor(globalThis, appEnvSlot)
    setAppEnvironment({
      getPath: () => tempDir(),
      getAppPath: () => tempDir(),
      getVersion: () => '0.0.0',
      isPackaged: () => false,
      onWillQuit: () => {},
      exit: () => {},
      getAppMetrics: () => []
    })
    initializeActiveTeamProfile('/orca', cloudProfile)
  })

  afterEach(async () => {
    await setConnectorFlag(null)
    Object.defineProperty(
      globalThis,
      appEnvSlot,
      savedSlot ?? { value: undefined, writable: true, configurable: true }
    )
    for (const [key, value] of savedEnv) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    }
  })

  it('stops the enabled instance and clears runtime.larkHost when the registered stop runs', async () => {
    const installed = installSharedRuntimeLarkHost(runtime, {
      isEnabled: () => true,
      loadService: async () => ({
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the recording stub is structurally a LarkHostService for the installer's contract.
        LarkHostService: RecordingLarkHostService as unknown as typeof LarkHostService
      })
    })
    const host = await installed.ensureStarted()
    expect(host).toBeInstanceOf(RecordingLarkHostService)
    expect(runtime.larkHost).toBe(host)

    // The stop both production shutdown chains register: the instance's listeners and
    // connections tear down exactly once and the RPC-visible host is cleared.
    installed.stop()
    const recording = host instanceof RecordingLarkHostService ? host : null
    expect(recording?.stoppedCalls).toBe(1)
    expect(runtime.larkHost).toBeNull()
  })

  it('stop() revokes the connector switch listener: later toggles never restart the host', async () => {
    const installed = installSharedRuntimeLarkHost(runtime, {
      // No isEnabled seam: the production switch gate drives activation.
      loadService: async () => ({
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the recording stub is structurally a LarkHostService for the installer's contract.
        LarkHostService: RecordingLarkHostService as unknown as typeof LarkHostService
      })
    })
    await setConnectorFlag(true)
    await flushActivation()
    const first = RecordingLarkHostService.created.at(-1)
    expect(runtime.larkHost).toBe(first)

    installed.stop()
    expect(first?.stoppedCalls).toBe(1)
    expect(runtime.larkHost).toBeNull()

    // The switch subscription is gone: an off/on churn after shutdown creates nothing new.
    await setConnectorFlag(false)
    await setConnectorFlag(true)
    await flushActivation()
    expect(runtime.larkHost).toBeNull()
    expect(RecordingLarkHostService.created).toHaveLength(1)
  })

  it('registers the lark stop on the backend runtime shutdown cleanup chain', () => {
    const stopLarkHost = vi.fn()
    const cleanups: BackendServiceCleanup[] = []
    registerOrcadRuntimeShutdownSteps(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the shutdown steps only call the three runtime stoppers stubbed here.
      {
        closeNotificationDismissals: () => {},
        stopRestoredMailRedrive: () => {},
        stopLegacyWorkerTerminalRecovery: () => {}
      } as unknown as OrcaRuntimeService,
      (cleanup) => cleanups.push(cleanup),
      stopLarkHost
    )
    expect(cleanups).toHaveLength(4)
    for (const cleanup of cleanups) {
      void cleanup({ failed: false })
    }
    expect(stopLarkHost).toHaveBeenCalledTimes(1)
  })
})
