import { afterAll, vi } from 'vitest'
import { ORCHESTRATION_METHODS } from './orchestration'
import { isStreamingMethod, eraseRpcMethods, type RpcContext, type RpcMethod } from '../../core'
import { OrchestrationDb } from '../../../orchestration/db/orchestration-db'
import '../../../orchestration/db/contract-constants'
import '../../../orchestration/db/messages/mailbox-routing-page'
import '../../../orchestration/db/dispatch-row-writer'
import '../../../orchestration/db/attempt-outcome-projection'
import { OrcaRuntimeService } from '../../../orca-runtime'
import { stopStructuredAgentSessionRuntime } from '../../../agent-session/installation/structured-agent-session-runtime'
import { closeTestJournalHostDatabases } from '../../../../native-chat/agent-session-journal/store-lifecycle/journal-host-database-test-support'
import { closeBotsDbStores } from '../../../../bots/db-worker/bots-db-worker-entry'

export const COORDINATOR_PANE_KEY = 'tab_coord:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

export type OrchestrationRpcState = {
  db: OrchestrationDb
  runtime: OrcaRuntimeService
  ctx: RpcContext
  activeRunId: string | undefined
}

/** As its process exiting would: close the orchestration database this runtime holds, naming it. */
class HarnessRuntime extends OrcaRuntimeService {
  closeOrchestrationDb(): OrchestrationDb | null {
    const database = this._orchestrationDb
    database?.close()
    this._orchestrationDb = null
    return database
  }
}

/** Per-file instance of the shared orchestration RPC fixture: in-memory DB, spied runtime, run scoping. */
export function createOrchestrationRpcHarness() {
  let db: OrchestrationDb
  let dbOpen = false
  let runtime: HarnessRuntime | undefined
  let activeRunId: string | undefined
  let databasePath = ':memory:'

  const coordinatorPaneKey = COORDINATOR_PANE_KEY

  function setup(
    withBoundRun = true,
    store: ConstructorParameters<typeof OrcaRuntimeService>[0] = null,
    path = ':memory:'
  ): OrchestrationRpcState {
    databasePath = path
    db = new OrchestrationDb(path)
    dbOpen = true
    const current = new HarnessRuntime(store)
    runtime = current
    current.setOrchestrationDb(db)
    vi.spyOn(current, 'getTerminalPaneKey').mockImplementation((handle) =>
      handle === 'term_coord' ? coordinatorPaneKey : null
    )
    vi.spyOn(current, 'getLiveTerminalPaneKey').mockImplementation((handle) =>
      current.getTerminalPaneKey(handle)
    )
    vi.spyOn(current, 'getTerminalProcessIncarnation').mockImplementation((handle) =>
      handle.startsWith('term_') ? `runtime_test:${handle}:1` : null
    )
    if (withBoundRun) {
      activeRunId = db.createRun({
        objective: 'Test Run',
        coordinatorHandle: 'term_coord',
        coordinatorPaneKey
      }).id
      // Default fixtures to the current contract; test legacy behavior explicitly.
      const createTask = db.createTask.bind(db)
      db.createTask = (task) => createTask({ ...task, runId: task.runId ?? activeRunId })
      const insertMessage = db.insertMessage.bind(db)
      db.insertMessage = (message) =>
        insertMessage({ ...message, runId: message.runId ?? activeRunId })
    } else {
      activeRunId = undefined
    }
    return { db, runtime, ctx: { runtime }, activeRunId }
  }

  let pending: Promise<void> | null = null

  // Mail paths can open the worker's journal and the runtime's own databases under the per-file
  // userData; Windows keeps the files locked until every connection closes, so release them the
  // way the process would at exit. Some suites call cleanup without awaiting it, so the file's
  // afterAll holds the release instead of racing the harness's own database close.
  function cleanup(): void {
    // Snapshot this test's instances: release runs asynchronously and setup() has often already
    // bound the next test's database and runtime by the time its later steps run.
    const closingRuntime = runtime
    runtime = undefined
    const closingDb = dbOpen ? db : null
    dbOpen = false
    pending = (async () => {
      await stopStructuredAgentSessionRuntime()
      await closeTestJournalHostDatabases()
      const closedByRuntime = closingRuntime?.closeOrchestrationDb() ?? null
      closeBotsDbStores()
      if (closingDb && closingDb !== closedByRuntime) {
        closingDb.close()
      }
    })()
  }

  afterAll(async () => {
    await pending
    pending = null
  })

  function findMethod(name: string): RpcMethod {
    const method = eraseRpcMethods(ORCHESTRATION_METHODS).find((m) => m.name === name)
    if (!method || isStreamingMethod(method)) {
      throw new Error(`Method not found: ${name}`)
    }
    return method
  }

  // Read ctx per call because tests rebind it.
  async function call(name: string, params: Record<string, unknown>, ctx: RpcContext) {
    const method = findMethod(name)
    const scopedParams = { ...params }
    if (activeRunId) {
      if (name === 'orchestration.taskCreate' || name === 'orchestration.taskUpdate') {
        scopedParams.run ??= activeRunId
        scopedParams.callerTerminalHandle ??= 'term_coord'
      } else if (name === 'orchestration.taskList') {
        scopedParams.run ??= activeRunId
      } else if (name === 'orchestration.dispatch') {
        scopedParams.run ??= activeRunId
        scopedParams.from ??= 'term_coord'
      } else if (
        name === 'orchestration.gateCreate' ||
        name === 'orchestration.gateResolve' ||
        name === 'orchestration.gateList'
      ) {
        // Omit explicit run to exercise gate lookup from the sender's binding.
        scopedParams.from ??= 'term_coord'
      }
    }
    const parsed = method.params ? method.params.parse(scopedParams) : undefined
    return method.handler(parsed, ctx)
  }

  function reopenDatabase(): OrchestrationDb {
    db.close()
    db = new OrchestrationDb(databasePath)
    if (runtime) {
      runtime.setOrchestrationDb(db)
    }
    return db
  }

  return { coordinatorPaneKey, setup, cleanup, findMethod, call, reopenDatabase }
}
