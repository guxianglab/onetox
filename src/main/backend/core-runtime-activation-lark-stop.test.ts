// Review round 4: `activateBackendRuntime` constructed the shared runtime (and with it the
// Feishu/Lark installer) at one point but only registered `stopLarkHost` much later, so any
// startup failure in between (runtime service mounting, PTY registration, terminal recovery)
// ran the profile cleanup without ever stopping the installed Lark host. These tests walk the
// production `activateBackendRuntime` with the real `BackendServiceLifetime` cleanup chain:
// a normal shutdown still stops the host exactly once, after RPC stop and before the profile
// flush, and a mid-startup failure now stops it too. The heavy host modules are stubbed out;
// `registerOrcadRuntimeShutdownSteps` stays real so the shutdown-step wiring is exercised.
import { setAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { BackendServiceLifetime } from './service-composition'
import { activateBackendRuntime } from './core-runtime-activation'
import { attachOrcadRuntimeServices } from '../orcad/host-runtime/orcad-runtime-attachments'
import type * as orcadRuntimeAttachmentsModule from '../orcad/host-runtime/orcad-runtime-attachments'
import type { BackendCoreHost } from './core-runtime'
import type { BackendCoreProfileShutdown } from './core-profile-shutdown'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const h = vi.hoisted(() => {
  const order: string[] = []
  return {
    order,
    stopLarkHost: vi.fn(() => {
      order.push('lark-stop')
    }),
    stopRpc: vi.fn(() => {
      order.push('rpc-stop')
    }),
    runtime: {
      beginStructuredAgentSessionStartupOpen: () => {},
      attachAgentStatusStore: () => () => {},
      agentTransitions: { seedRestoredRows: () => {} },
      getRuntimeId: () => 'core-runtime-activation-lark-stop-test',
      closeNotificationDismissals: () => {},
      stopRestoredMailRedrive: () => {},
      stopLegacyWorkerTerminalRecovery: () => {}
    },
    profileStore: {
      getSettings: () => ({}),
      getRepos: () => [],
      hasStagedOrcadMigrationCatalog: () => false
    },
    chatJournal: {
      open: { legacySessionTabIds: [] as string[] },
      maintenanceAfter: () => {},
      serving: () => {}
    }
  }
})

vi.mock('./core-daemon-startup', () => ({
  prepareBackendDaemon: async () => ({ ready: Promise.resolve() })
}))
vi.mock('../workspaces/removal/worktree-removal-records-load', () => ({
  prepareWorktreeRemovalsForStore: async () => {}
}))
vi.mock('../workspaces/removal/worktree-removal-lifetime', () => ({
  worktreeRemovalLifetime: {
    close: () => {},
    resume: () => {},
    signal: new AbortController().signal
  }
}))
vi.mock('../orcad/host-lifecycle/orcad-lifecycle', () => ({
  startOrcadAgentSessionRecordStoreOpen: async () => h.chatJournal,
  stopOrcadStructuredAgentSessions: () => {}
}))
vi.mock('../runtime/hosts/management/remote-server-updater', () => ({
  closeRemoteServerUpdater: async () => {}
}))
vi.mock('../orcad/host-lifecycle/idle-exit/orcad-managed-idle-exit-host', () => ({
  beginOrcadIdleExit: () => ({ previousIdleStop: undefined, start: async () => {} })
}))
vi.mock('../orcad/host-runtime/orcad-schedulers', () => ({
  orcadSchedulersKeepHostBusy: () => false,
  startOrcadSchedulers: () => ({ automations: {} })
}))
vi.mock('../orcad/diagnostics/orcad-startup-timing', () => ({
  createOrcadStartupTimingForHost: () => ({
    time: async (_stage: string, step: () => unknown) => await step(),
    report: () => {}
  })
}))
vi.mock('../orcad/host-runtime/orcad-restored-terminal-authority', () => ({
  restoreOrcadTerminalAuthority: async () => {}
}))
vi.mock('../runtime/rpc/startup/orcad-readiness', () => ({
  installOrcadFeatureReadiness: () => ({ open: () => {} })
}))
vi.mock('../../shared/agent-hook-listener/configuration/agent-status-hooks-setting', () => ({
  isAgentStatusHooksEnabled: () => false
}))
vi.mock('../orcad/host-lifecycle/orcad-supervisor-channel', () => ({
  commitOrcadCandidateWithHealth: async () => ({}),
  orcadCandidateUncommitted: () => false
}))
vi.mock('../orcad/host-runtime/orcad-runtime-attachments', async (importOriginal) => {
  const actual = await importOriginal<typeof orcadRuntimeAttachmentsModule>()
  return {
    ...actual,
    attachOrcadRuntimeServices: vi.fn(),
    installOrcadDaemonProviderRelayRoute: () => false,
    publishOrcadRuntimeGraph: async () => {},
    repairOrcadDuplicatePtyPanes: async () => {},
    startOrcadManagedRuntimeReleases: async () => {}
  }
})
vi.mock('./shared-runtime-construction', () => ({
  attachSharedRuntimeHostPorts: () => {},
  bindSharedRuntimeAgentHooks: () => {},
  createSharedOrcaRuntime: () => ({
    runtime: h.runtime,
    observedPaneIdentities: {},
    stopLarkHost: h.stopLarkHost
  })
}))
vi.mock('../orcad/host-runtime/orcad-runtime-rpc', () => ({
  createOrcadRuntimeRpcServer: () => ({
    stop: h.stopRpc,
    start: async () => {},
    openCommittedAdmission: () => {}
  })
}))
vi.mock('../ipc/pty/register-headless-runtime', () => ({
  registerHeadlessPtyRuntime: async () => {}
}))
vi.mock('../ipc/pty/provider/registry', () => ({
  getLocalPtyProvider: () => null
}))
vi.mock('../server/serve-readiness', () => ({
  ServeReadinessPublisher: class {
    async publish(): Promise<void> {}
  }
}))
vi.mock('../server/serve-pairing-readiness', () => ({
  servePublishMode: () => 'standalone'
}))
vi.mock('../orcad/serve-startup/orcad-serve-readiness', () => ({
  buildOrcadServeReadiness: async () => ({})
}))
vi.mock('../orcad/profile-state/orcad-profile-state-startup', () => ({
  createOrcadProfileStateStartup: async () => ({ store: h.profileStore, authority: {} })
}))
vi.mock('../daemon/providers/lifecycle/daemon-provider-state', () => ({
  daemonOwnsFreshPersistentPtys: () => false
}))
vi.mock('../daemon/sessions/daemon-session-scrollback-window', () => ({
  resolveDaemonSessionScrollbackRows: () => 1000
}))
vi.mock('../orcad/diagnostics/orcad-health', () => ({
  collectOrcadHealth: async () => ({})
}))
vi.mock('../agent-hooks/server/agent-hook-server', () => ({
  agentHookServer: {
    subscribeEnrichedStatus: () => () => {},
    setStatusHooksEnabled: () => {},
    openHeldIngress: async () => {},
    getStatusSnapshot: () => ({})
  }
}))
vi.mock('../agent-hooks/installation/managed-agent-hook-controls', () => ({}))
vi.mock('../agent-hooks/runtime/hook-status-session-tabs-republish', () => ({
  installHookStatusSessionTabsRepublish: () => () => {}
}))
vi.mock('../orcad/host-runtime/orcad-managed-agent-hooks', () => ({
  startOrcadAgentHookServer: async () => {},
  startOrcadManagedAgentHooks: () => ({ readinessPublished: () => {} }),
  stopOrcadAgentListeners: () => {}
}))
vi.mock('../runtime/terminal/identity/agent-status-observed-pane-identity', () => ({
  AgentStatusObservedPaneIdentities: class {},
  AgentStatusObservedPaneIdentityCapture: class {
    observe(): void {}
    attach(): void {}
  }
}))
vi.mock('../ipc/filesystem/watcher-process/parcel-watcher-process', () => ({
  disposeWatcherProcessAndWait: async () => {}
}))
vi.mock('../diagnostics/event-loop-delay-probe', () => ({
  startEventLoopDelayProbe: () => {}
}))
vi.mock('../native-chat/agent-session-journal/journal-legacy-retirement-relay', () => ({
  installLegacyJournalRetirementRelay: () => () => {}
}))
vi.mock('../runtime/agent-session/ownership/agent-session-claim-identity', () => ({
  loadAgentSessionClaimSigner: () => undefined
}))
vi.mock('../orcad/host-runtime/orcad-paired-environment-options', () => ({
  createOrcadPairedEnvironmentOptions: () => ({ runtimeOptions: {}, bindRpc: () => {} })
}))
vi.mock('../ipc/runtime-environments/catalog/runtime-environment-removed-transports', () => ({
  watchRemovedRuntimeEnvironmentTransports: () => () => {}
}))
vi.mock('../runtime/agent-state-rules/agent-state-rules-live-update', () => ({
  startAgentStateRulesLiveUpdates: () => {}
}))
vi.mock('../workspaces/removal/worktree-trash', () => ({
  collectWorktreeTrashSweepRoots: async () => [],
  sweepStaleWorktreeTrash: async () => {}
}))
vi.mock('../runtime/orchestration/db/maintenance/orchestration-db-incremental-conversion', () => ({
  maintainOrchestrationDbAtQuit: async () => {}
}))

function buildHost(): BackendCoreHost {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub only provides the lifecycle hooks activateBackendRuntime calls; every heavy consumer module is stubbed out above.
  return {
    userDataPath: '/orca',
    supervised: true,
    options: { bind: undefined },
    prepareCliLauncher: async () => {},
    prepareSecrets: async () => {},
    runQuitHandlers: () => {},
    onProgress: () => {}
  } as unknown as BackendCoreHost
}

function buildProfileShutdown(): BackendCoreProfileShutdown {
  const finalize = vi.fn(async () => {
    h.order.push('profile-finalize')
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the recording stub carries the finalize handle activation registers plus the fields it assigns; the flush internals stay unused.
  return {
    store: undefined,
    paneGrids: undefined,
    paintLedger: undefined,
    finalize
  } as unknown as BackendCoreProfileShutdown
}

const savedSlot = new Map<PropertyKey, PropertyDescriptor | undefined>()
const appEnvSlot = Symbol.for('orca.host.appEnvironment')
const dirs: string[] = []

describe('activateBackendRuntime lark host stop registration', () => {
  beforeEach(() => {
    h.order.length = 0
    h.stopLarkHost.mockClear()
    h.stopRpc.mockClear()
    vi.mocked(attachOrcadRuntimeServices).mockReset()
    vi.mocked(attachOrcadRuntimeServices).mockResolvedValue(undefined)
    savedSlot.set(appEnvSlot, Object.getOwnPropertyDescriptor(globalThis, appEnvSlot))
    setAppEnvironment({
      getPath: () => {
        const dir = mkdtempSync(join(tmpdir(), 'activation-lark-stop-'))
        dirs.push(dir)
        return dir
      },
      getAppPath: () => tmpdir(),
      getVersion: () => '0.0.0',
      isPackaged: () => false,
      onWillQuit: () => {},
      exit: () => {},
      getAppMetrics: () => []
    })
  })

  afterEach(() => {
    Object.defineProperty(
      globalThis,
      appEnvSlot,
      savedSlot.get(appEnvSlot) ?? { value: undefined, writable: true, configurable: true }
    )
    savedSlot.delete(appEnvSlot)
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
    }
  })

  it('stops the lark host once on a normal shutdown, after RPC stop and before the profile flush', async () => {
    const lifetime = new BackendServiceLifetime()
    const profileShutdown = buildProfileShutdown()
    await activateBackendRuntime(buildHost(), (cleanup) => lifetime.add(cleanup), profileShutdown)
    // Startup alone must not stop the host.
    expect(h.stopLarkHost).not.toHaveBeenCalled()

    await lifetime.stop()
    expect(h.stopLarkHost).toHaveBeenCalledTimes(1)
    expect(profileShutdown.finalize).toHaveBeenCalledTimes(1)
    expect(h.stopRpc).toHaveBeenCalledTimes(1)
    // The shared-runtime cleanup registered at construction and the shutdown-step registration
    // both fire, but the once-guard keeps the host's stop to a single call, still ordered
    // after RPC stop and before the profile's final flush.
    expect(h.order).toEqual(['rpc-stop', 'lark-stop', 'profile-finalize'])
  })

  it('stops the lark host and finalizes the profile when runtime service mounting fails mid-startup', async () => {
    vi.mocked(attachOrcadRuntimeServices).mockRejectedValue(
      new Error('injected runtime service mounting failure')
    )
    const lifetime = new BackendServiceLifetime()
    const profileShutdown = buildProfileShutdown()
    await expect(
      activateBackendRuntime(buildHost(), (cleanup) => lifetime.add(cleanup), profileShutdown)
    ).rejects.toThrow('injected runtime service mounting failure')
    // Registration happens at construction; the failed startup itself ran no cleanup yet.
    expect(profileShutdown.finalize).not.toHaveBeenCalled()

    await lifetime.stop()
    // The failure window between construction and the shutdown-step registration no longer
    // skips the installed host: the profile cleanup and the lark stop both run, exactly once.
    expect(h.stopLarkHost).toHaveBeenCalledTimes(1)
    expect(profileShutdown.finalize).toHaveBeenCalledTimes(1)
    // RPC never started, so it never stops.
    expect(h.stopRpc).not.toHaveBeenCalled()
  })
})
