import type { MockInstance } from 'vitest'
import type { AgentSessionRecordStore } from '../records/agent-session-record-store'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import type { StructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, vi } from 'vitest'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { getDefaultWorkspaceSession } from '../../../../shared/orca-profiles/constants'
import { structuredAgentSessionTabId } from '../../../../shared/agent-session/view/structured-agent-session-projection'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import {
  createStore,
  closeTestStores,
  testState
} from '../../../persistence/persistence-test-harness'
import {
  prepareAuthorityProfileEnv,
  removeDirectory
} from './structured-agent-session-tab-authority-env.test-support'
import { closeTestJournalHostDatabases } from '../../../native-chat/agent-session-journal/store-lifecycle/journal-host-database-test-support'
import { getStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { openTestAgentSessionRecordStoreSlot } from '../records/agent-session-record-store-test-harness'
import { seedTestAgentSessionRecordStore } from '../records/agent-session-record-store-persistence.test-fixture'
import { createStructuredAgentSessionLogger } from '../../../native-chat/agent-session-wire/host/structured-agent-session-logger'
import { OrcaRuntimeService } from '../../orca-runtime'
import { withChatTabChanges } from '../../session-tabs/chat/agent-session-tab-layout'
import { collectSavedStructuredAgentSessionIds } from './saved-structured-agent-session-restoration'
import { chatTabCommandsSettled } from '../../terminal/layout/session-layout-apply.test-fixture'
import { stopStructuredAgentSessionRuntime } from '../installation/structured-agent-session-runtime'
import { closeOrchestrationReader } from '../../orchestration/db/reader-worker/orchestration-reader-client'
import { closeBotsDbStores } from '../../../bots/db-worker/bots-db-worker-entry'
import { inProcessBotsDbWorkerClient } from '../../../bots/bot-work-worker.test-fixture'

export const B = 'chat-b-0002',
  C = 'chat-c-0003',
  G = 'chat-gone-0004'
export let root: string
// A restore's launch continuation runs on its own and reads the recovery capsule under a lock file in `root`.
const launchContinuations = new Set<Promise<unknown>>()
async function launchContinuationsSettled(): Promise<void> {
  const pending = [...launchContinuations]
  launchContinuations.clear()
  await Promise.all(pending)
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'orca-tab-authority-'))
  testState.dir = root
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
// Every runtime a test opened, a reloaded one's predecessor too: each holds `root`'s orchestration
// database open until its process would exit.
const runtimes = new Set<AuthorityRuntime>()

// The removal's bounded retry can wait ~9 s on CI, within vitest's default hook timeout.
afterEach(async () => {
  await chatTabCommandsSettled()
  await launchContinuationsSettled()
  await stopStructuredAgentSessionRuntime()
  await closeTestStores()
  await closeTestJournalHostDatabases()
  // A connection left open writes its WAL while `root` is removed (ENOTEMPTY on CI); a late writer is retried below.
  for (const runtime of runtimes) {
    await runtime.closeOrchestrationDb()
  }
  runtimes.clear()
  closeBotsDbStores()
  vi.restoreAllMocks()
  await removeDirectory(root)
})

export class AuthorityRuntime extends OrcaRuntimeService {
  constructor(...args: ConstructorParameters<typeof OrcaRuntimeService>) {
    super(...args)
    runtimes.add(this)
  }

  /** As its process quitting would: stop the orchestration maintenance timers, join the off-main
   *  checkpoint thread and close the orchestration reader (each keeps its own connection to
   *  orchestration.db, and any one of them left running locks the file, -shm and -wal against the
   *  teardown's removal), then close the database itself. */
  async closeOrchestrationDb(): Promise<void> {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: teardown accesses private fields of RuntimeOrchestrationDatabaseAccess on the real runtime instance, as receipt-only-database-access.test.ts does.
    const fields = this as unknown as {
      _orchestrationDb: { close(): void } | null
      orchestrationDbMaintenance: { stop(): Promise<void> } | undefined
      orchestrationCheckpoints: { stop(): Promise<void> } | undefined
    }
    const db = fields._orchestrationDb
    if (!db) {
      return
    }
    fields._orchestrationDb = null
    await Promise.all([
      fields.orchestrationDbMaintenance?.stop() ?? Promise.resolve(),
      fields.orchestrationCheckpoints?.stop() ?? Promise.resolve(),
      closeOrchestrationReader()
    ])
    db.close()
  }

  protected override createBotsDbWorkerClient() {
    return inProcessBotsDbWorkerClient()
  }

  protected override structuredAgentCatalogDependencies() {
    const missing = () => ({ command: join(root, 'agent-not-installed'), prefixArgs: [] })
    return {
      ...super.structuredAgentCatalogDependencies(),
      resolveClaudeCommand: missing,
      resolveCodexCommand: missing
    }
  }

  protected override continueAfterStartupRestoration(restoration: Promise<void>) {
    const continuing = super.continueAfterStartupRestoration(restoration)
    launchContinuations.add(
      continuing.catch(() => {}).then(() => this.structuredAgentSessionLaunchContinuation.done)
    )
    return continuing
  }

  protected override async refreshMobileSessionPtyRecords() {
    return new Set<string>()
  }
  capturedSelection() {
    return this.legacyStructuredSessionTabIds
  }
  live(id: string) {
    return this.hasCurrentLocalStructuredSessionTab(id)
  }
}

export async function authorityProfile(
  ids: string[] = [B],
  options: {
    visible?: string[]
    records?: string[]
    /** Fields a seeded record has beyond the fixture's (a fork's `forkedFrom`, a saved name). */
    recordFields?: Record<string, Partial<AgentSessionRecord>>
  } = {},
  profile = createStore()
) {
  prepareAuthorityProfileEnv(profile, root)
  const group = profile.createProjectGroup({
    name: 'Chats',
    parentPath: root,
    connectionId: null,
    parentGroupId: null,
    createdFrom: 'manual'
  })
  const folder = profile.createFolderWorkspace({
    projectGroupId: group.id,
    folderPath: root,
    name: 'Chat owner'
  })
  const workspace: string = folderWorkspaceKey(folder.id)
  const records = (options.records ?? ids.filter((id) => id !== G)).map((id) => {
    const record = agentSessionRecordFixture(
      agentSessionLeaseFixture({
        sessionId: id,
        ownerProcess: null,
        reservedSpawnToken: null,
        claimStatus: 'released'
      })
    )
    return {
      ...record,
      ...options.recordFields?.[id],
      location: {
        ...record.location,
        ...options.recordFields?.[id]?.location,
        workspaceId: workspace
      }
    }
  })
  await seedTestAgentSessionRecordStore(root, {
    records,
    ...(options.visible
      ? {
          sessionTabs: options.visible.map((sessionId) => ({
            tabId: structuredAgentSessionTabId(sessionId),
            sessionId
          }))
        }
      : {})
  })
  const saved = withChatTabChanges(
    'local',
    getDefaultWorkspaceSession(),
    workspace,
    ids.map((sessionId) => ({
      open: { sessionId, agent: 'codex', tabId: structuredAgentSessionTabId(sessionId) }
    }))
  )
  if (saved) {
    profile.setWorkspaceSession(saved)
  }
  await profile.flushPendingOrThrowAsync()
  return { profile, workspace, groupId: group.id, folderId: folder.id }
}

export type AuthorityProfile = Awaited<ReturnType<typeof authorityProfile>>

export type AuthorityRig = AuthorityProfile & {
  runtime: AuthorityRuntime
  store: AgentSessionRecordStore
  host: StructuredAgentSessionHost
  acquire: MockInstance<StructuredAgentSessionHost['deps']['adapter']['acquire']>
}

export async function openAuthorityRuntime(
  rig: AuthorityProfile,
  runtime = new AuthorityRuntime(rig.profile),
  installFirst = false
): Promise<AuthorityRig> {
  await openTestAgentSessionRecordStoreSlot({
    stateDirectory: root,
    hostId: 'local',
    legacySessionTabIds: runtime.capturedSelection(),
    teammateHomeBots: () => [],
    logger: createStructuredAgentSessionLogger()
  })
  // Exercise the production admission route before the real host installer reuses its slot.
  if (installFirst) {
    await runtime.ensureStructuredAgentSessionHost()
  }
  const store = await runtime.openAgentSessionRecordStore()
  await runtime.ensureStructuredAgentSessionHost()
  const host = getStructuredAgentSessionHost()
  if (!host) {
    throw new Error('the production host must be installed')
  }
  host.stopDelivery()
  host.deps.onSessionStatusChanged = undefined
  host.deps.conversationNaming = undefined
  host.deps.statusSink = { publish: vi.fn(), forget: vi.fn() }
  const acquire = vi
    .spyOn(host.deps.adapter, 'acquire')
    .mockRejectedValue(new Error('no providers in a visibility contract'))
  return { ...rig, runtime, store, host, acquire }
}

export function savedIds(rig: AuthorityProfile) {
  return collectSavedStructuredAgentSessionIds(rig.profile.getWorkspaceSession('local'))
}
export function replaceSaved(rig: AuthorityProfile, ids: string[]) {
  const next = withChatTabChanges(
    'local',
    getDefaultWorkspaceSession(),
    rig.workspace,
    ids.map((sessionId) => ({
      open: { sessionId, agent: 'codex', tabId: structuredAgentSessionTabId(sessionId) }
    }))
  )
  rig.profile.setWorkspaceSession(next ?? getDefaultWorkspaceSession())
}
export async function holdStartup(rig: AuthorityRig) {
  const entered = Promise.withResolvers<void>(),
    release = Promise.withResolvers<void>()
  const capsule = rig.host.deps.recoveryCapsule
  if (!capsule) {
    throw new Error('the production capsule must be installed')
  }
  const list = capsule.list.bind(capsule)
  vi.spyOn(capsule, 'list').mockImplementationOnce(async (now) => {
    entered.resolve()
    await release.promise
    return list(now)
  })
  const restore = rig.runtime.restoreStructuredAgentSessionTabs()
  await entered.promise
  return async () => {
    release.resolve()
    await restore
    await chatTabCommandsSettled()
  }
}
/** `restore: false` leaves the restore to the first call that needs it, as a host's cold start does. */
export async function physicalReload(rig: AuthorityRig, options: { restore?: false } = {}) {
  await chatTabCommandsSettled()
  await launchContinuationsSettled()
  await stopStructuredAgentSessionRuntime()
  rig.profile.flushOrThrow()
  await closeTestStores()
  await closeTestJournalHostDatabases()
  const profile = createStore()
  const fresh = await openAuthorityRuntime({ ...rig, profile }, new AuthorityRuntime(profile))
  if (options.restore !== false) {
    await fresh.runtime.restoreStructuredAgentSessionTabs()
  }
  await chatTabCommandsSettled()
  return fresh
}
